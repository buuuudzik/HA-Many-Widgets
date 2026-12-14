import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import {translate,resolveLanguage} from '../many_widgets/web/locale.mjs'
import {widgets,widgetYaml} from '../many_widgets/web/catalog.mjs'
import {parseWidgetYaml} from '../many_widgets/tools/yaml-config.mjs'

const widget=widgets.find(item=>item.id==='entrance-door')
const defaults=parseWidgetYaml(widgetYaml(widget),widget.type)
const shared=fs.readFileSync(new URL('../many_widgets/cards/shared/autoclose.mjs',import.meta.url),'utf8')
  .replace(/^import.*$/gm,'').replace(/^export /gm,'')
const source=shared+'\n'+fs.readFileSync(new URL('../many_widgets/cards/entrance-door.mjs',import.meta.url),'utf8')
  .replace(/^import.*$/gm,'')
const template = (strings, ...values) => String.raw({ raw: strings }, ...values);
const context = {
  LitElement: class {},
  html: template,
  css: template,
  customElements: { define() {}, get() {} },
  translate, resolveLanguage,
};
const { EntranceDoor } = vm.runInNewContext(
  source + "\n({ EntranceDoor })",
  context,
);

function setup(config = {}) {
  const card = new EntranceDoor();
  card.setConfig({entities:{...defaults.entities,...config.entities}});
  const calls = [];
  card.hass = {
    language:"pl", states: {},
    async callService(domain, service, data) {
      calls.push({ domain, service, ...data });
    },
  };
  const setState = (name, state, attributes = {}) => {
    card.hass.states[card.config.entities[name]] = { state, attributes };
  };
  return { card, calls, setState };
}

test("uses the default entities and supports partial overrides", () => {
  const { card } = setup({ entities: { lock: "lock.other_door" } });
  assert.deepEqual({ ...card.config.entities }, {
    lock: "lock.other_door",
    contact: "binary_sensor.kontaktron_drzwi_wejsciowe_contact",
    autocloseEnabled: "input_boolean.drzwi_autozamykanie_wl_wyl",
    autocloseDuration: "input_number.drzwi_autozamykanie_czas",
    autocloseAt: "input_number.drzwi_autozamykanie_kiedy",
  });
  assert.equal(setup().card.config.entities.lock, "lock.narcyzowa_budziki");
});

test("only locks an unlocked door when its contact confirms it is closed", async () => {
  const { card, calls, setState } = setup({
    entities: { lock: "lock.other_door", contact: "binary_sensor.other_door" },
  });
  setState("lock", "unlocked");
  await card.setLock(true);
  for (const contact of ["on", "unavailable", "unknown"]) {
    setState("contact", contact);
    await card.setLock(true);
  }
  setState("contact", "off");
  assert.deepEqual(calls, []);

  setState("lock", "unlocked");
  await card.setLock(true);
  assert.deepEqual(calls, [{ domain: "lock", service: "lock", entity_id: "lock.other_door" }]);
});

test("unlocks a locked lock even when the contact is unavailable", async () => {
  const { card, calls, setState } = setup();
  setState("contact", "unavailable");
  setState("lock", "unlocked");
  await card.setLock(false);
  assert.deepEqual(calls, []);

  setState("lock", "locked");
  await card.setLock(false);
  assert.deepEqual(calls, [{
    domain: "lock", service: "unlock", entity_id: "lock.narcyzowa_budziki",
  }]);
});

test("toggles the configured autoclose helper only when its state is known", async () => {
  const { card, calls, setState } = setup({
    entities: { autocloseEnabled: "input_boolean.other_autoclose" },
  });
  for (const state of ["off", "on", "unavailable"]) {
    setState("autocloseEnabled", state);
    await card.setAutocloseEnabled();
  }
  assert.deepEqual(calls, ["turn_on", "turn_off"].map(service => ({
    domain: "input_boolean", service, entity_id: "input_boolean.other_autoclose",
  })));
});

test("renders autoclose status, duration constraints, and the card version", () => {
  const { card, setState } = setup();
  assert.doesNotMatch(card.render(), /autoclose-chip/);
  setState("autocloseEnabled", "off");
  assert.doesNotMatch(card.render(), /autoclose-chip/);
  setState("autocloseEnabled", "on");
  assert.match(card.render(), /Autozamykanie · Niedostępny/);
  setState("autocloseDuration", "10", { unit_of_measurement: "min", min: 5, max: 30, step: 5 });
  assert.match(card.render(), /autozamykanie po 10 min/);
  assert.doesNotMatch(card.render(), /Wersja karty/);

  card.settingsOpen = true;
  const settings = card.render();
  assert.match(settings, /Czas autozamykania: <output>10 min/);
  assert.match(settings, /min=5 max=30 step=5/);
});

test("saves a valid duration and ignores invalid or disabled inputs", async () => {
  const { card, calls, setState } = setup({
    entities: { autocloseDuration: "input_number.other_duration" },
  });
  setState("autocloseDuration", "10", {min:5,max:30,step:5});
  for (const n of [15, 2, 31, 16, NaN]) await card.setAutocloseDuration(n);
  assert.deepEqual(calls, [{
    domain: "input_number", service: "set_value", entity_id: "input_number.other_duration", value: 15,
  }]);
});

test("blocks duplicate commands in flight and reports service errors", async () => {
  const { card, setState } = setup();
  setState("lock", "locked");
  let requests = 0;
  let rejectRequest;
  card.hass.callService = () => {
    requests += 1;
    return new Promise((resolve, reject) => { rejectRequest = reject; });
  };

  const unlock = card.setLock(false);
  assert.equal(card.pending, "lock");
  await card.setLock(false);
  assert.equal(requests, 1);
  rejectRequest(new Error("Brak połączenia"));
  await unlock;
  assert.equal(card.pending, null);
  assert.match(card.render(), /role="alert">Nie udało się zmienić stanu zamka\. Brak połączenia/);
});

test("the settings gear toggles its active state and the panel", () => {
  const { card } = setup();
  const handlers = [];
  const previousHtml = context.html;
  context.html = (strings, ...values) => {
    handlers.push(...values.filter((value, index) =>
      typeof value === "function" && strings[index].endsWith("@click=")));
    return previousHtml(strings, ...values);
  };
  try {
    assert.match(card.render(), /class="settings"[\s\S]*?aria-expanded=false/);
    const toggle = handlers[0];
    toggle();
    assert.match(card.render(), /class="settings active"[\s\S]*?aria-expanded=true/);
    assert.match(card.render(), /id="door-settings"/);
    toggle();
    assert.doesNotMatch(card.render(), /id="door-settings"/);
  } finally {
    context.html = previousHtml;
  }
});

test("combines door and lock icons and warns when the autoclose deadline approaches", () => {
  const { card, setState } = setup();
  setState("contact", "off");
  setState("lock", "locked");
  assert.match(card.render(), /class="door-symbol"[\s\S]*?mdi:door-closed[\s\S]*?class="lock-badge"[\s\S]*?icon=mdi:lock>/);
  setState("contact", "on");
  setState("lock", "unlocked");
  setState("autocloseEnabled", "on");
  setState("autocloseDuration", "90");
  setState("autocloseAt", String(Date.now() / 1000 + 8));
  assert.match(card.render(), /class="door-symbol"[\s\S]*?mdi:door-open[\s\S]*?class="lock-badge"[\s\S]*?mdi:lock-open-variant/);
  assert.match(card.render(), /autoclose-chip warning[\s\S]*?zamknięcie za 8s/);
  setState("autocloseAt", "0");
  assert.match(card.render(), /autozamykanie po 1min 30s/);
});


test("colours the combined status and describes what requires attention", () => {
  const { card, setState } = setup();
  for (const [contact, lock, level, message] of [
    ["off", "locked", "secure", "Drzwi zabezpieczone"],
    ["off", "unlocked", "attention", "Zarygluj drzwi przed odejściem."],
    ["off", "locking", "attention", "Poczekaj na potwierdzenie zaryglowania."],
    ["unavailable", "locked", "attention", "Sprawdź, czy drzwi są domknięte."],
    ["off", "unavailable", "attention", "Sprawdź stan zamka na miejscu."],
    ["on", "locked", "danger", "Domknij drzwi i sprawdź zamek."],
    ["off", "jammed", "danger", "Zamek zacięty. Sprawdź go na miejscu i ponów polecenie."],
  ]) {
    setState("contact", contact);
    setState("lock", lock);
    const output = card.render();
    assert.ok(output.includes(`class="status ${level}" role="status"`));
    assert.ok(output.includes(message));
  }
});

test("a jammed lock accepts a manual retry but only locks with a closed contact", async () => {
  const { card, calls, setState } = setup();
  setState("lock", "jammed");
  for (const contact of ["on", "unavailable"]) {
    setState("contact", contact);
    assert.equal(card.canSetLock(true), false);
    await card.setLock(true);
  }
  assert.deepEqual(calls, []);
  assert.equal(card.canSetLock(false), true);
  await card.setLock(false);
  setState("contact", "off");
  assert.equal(card.canSetLock(true), true);
  await card.setLock(true);
  assert.deepEqual(calls.map(({ service }) => service), ["unlock", "lock"]);
});

test('omitted helpers stay absent and YAML preview cannot operate the lock', async ()=>{
  const card=new EntranceDoor()
  const config=parseWidgetYaml(widgetYaml(widget,['lock.front','binary_sensor.front','','','']),widget.type)
  card.setConfig(config)
  assert.deepEqual(Object.keys(card.config.entities),['lock','contact'])
  card.hass={states:{'lock.front':{state:'locked'}}}
  assert.equal(card.canSetLock(false),false)
  assert.doesNotMatch(card.render(),/mdi:cog/)
  assert.throws(()=>card.setConfig({entities:{lock:'lock.front'}}))
})

test("unavailable lock permits both manual commands regardless of contact state", async () => {
  const { card, calls, setState } = setup();
  setState("lock", "unavailable");
  for (const contact of ["off", "on", "unknown", "unavailable"]) {
    setState("contact", contact);
    assert.equal(card.canSetLock(true), true);
    assert.equal(card.canSetLock(false), true);
    await card.setLock(true);
    await card.setLock(false);
    assert.deepEqual(calls.splice(0).map(call => call.service), ["lock", "unlock"]);
  }
});

test("every Niedostępny label allows both commands to the configured lock", async () => {
  const { card, calls, setState } = setup({entities:{lock:"lock.front"}});
  setState("contact", "off");
  for (const state of [undefined, "unknown", "unavailable", "unlatched", "other"]) {
    if (state !== undefined) setState("lock", state);
    const output = card.render();
    assert.match(output, /Zamek · Niedostępny/);
    const actions = output.split('class="actions"')[1].split('</div>')[0];
    assert.equal(actions.match(/\?disabled=false/g)?.length, 2);
    await card.setLock(true);
    await card.setLock(false);
    assert.deepEqual(calls.splice(0), [
      {domain:"lock", service:"lock", entity_id:"lock.front"},
      {domain:"lock", service:"unlock", entity_id:"lock.front"},
    ]);
  }
});

test("pending commands and read-only previews still disable controls", () => {
  const { card, setState } = setup();
  const checkDisabled = () => {
    assert.equal(card.canSetLock(true), false);
    assert.equal(card.canSetLock(false), false);
  };
  setState("lock", "unavailable");
  card.pending = "lock";
  checkDisabled();
  card.pending = null;
  delete card.hass.callService;
  checkDisabled();
});

test("autoclose presets honor the entity range and track slider edits before saving", () => {
  const { card, setState, calls } = setup();
  setState("autocloseEnabled", "on");
  setState("autocloseDuration", "900", {min:30,max:3600,step:1});
  card.settingsOpen = true;
  const settings = card.render();
  assert.match(settings, /auto-switch toggle-on/);
  assert.match(settings, /30s.*1min.*5min.*15min/s);
  assert.match(settings, /aria-pressed=true[^<]*>15min/);
  card.durationDraft = 301;
  assert.match(card.render(), /<output>5min 1s/);
  assert.equal(calls.length, 0);
  card.durationDraft = undefined;
  setState("autocloseDuration", "300", {min:60,max:600,step:60});
  assert.doesNotMatch(card.render(), />30s<|>15min</);
});
