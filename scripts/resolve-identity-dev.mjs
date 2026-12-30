// Node does not resolve the extensionless ./identity.dev import inside the
// platform identity helper. Point that one specifier at the committed .ts file.
export async function resolve(specifier, context, nextResolve) {
  if (specifier === './identity.dev' && context.parentURL?.includes('/cursor/identity.')) {
    return nextResolve('./identity.dev.ts', context)
  }
  return nextResolve(specifier, context)
}
