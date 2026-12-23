// The gate controller (or script) handles pulse duration and the step sequence.
export function gateCommand(entity) {
  if (typeof entity !== 'string' || !/^(button|input_button|script|switch)\.[a-z0-9_]+$/.test(entity))
    throw new Error('invalidEntity')
  const domain = entity.split('.')[0]
  return {domain, service: domain.endsWith('button') ? 'press' : 'turn_on'}
}
