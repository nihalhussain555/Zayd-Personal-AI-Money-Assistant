// A malformed or partial payload must never throw from inside a render path.
export const asArray = value => (Array.isArray(value) ? value : [])
