// Each outer transport must leave time for the inner layer to return its diagnostic.
export const backendTimeoutMs = 180_000
export const httpTimeoutMs = backendTimeoutMs + 5_000
export const desktopTimeoutMs = backendTimeoutMs + 10_000
export const socketTimeoutMs = desktopTimeoutMs + 5_000
export const socketClientTimeoutMs = socketTimeoutMs + 5_000
export const mcpToolTimeoutMs = socketClientTimeoutMs + 40_000
