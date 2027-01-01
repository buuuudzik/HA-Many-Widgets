# ManyWidgets

Open the app and use **Documentation** for setup instructions in your selected language.

- Search the catalog, try a demo, enter entity IDs, and copy YAML.
- Use **Install** on the card you want to register the dashboard resource from an administrator account. For YAML resources, use the displayed module URL once.
- Paste the card YAML into a manual card in your Home Assistant dashboard.
- Update the app normally and refresh the dashboard to load updated card assets.

[Full documentation and language options](https://github.com/buuuudzik/HA-Many-Widgets#manywidgets)

## Thermomix TM7

Add the JavaScript module `/local/manywidgets/thermomix-tm7.js` to Lovelace resources.
Use the cooking state sensor to infer related sensor, binary sensor and event IDs.
Optional YAML keys `tracker` and `update` select network presence and integration version.
For renamed entities, override individual suffixes under `entities`.

```yaml
type: custom:thermomix-tm7
entity: sensor.kuchnia_thermomix_tm7_cooking_state
tracker: device_tracker.thermomix_tm7
update: update.thermomix
entities:
  current_temperature: sensor.kuchnia_thermomix_tm7_current_temperature
```

The card only reads states visible to the current user. Network presence is independent of push connectivity.
