"""Find the nearest enclosing linked group for a native qualified node ID."""


def scope_at(scopes, qualified_id, default):
    while qualified_id:
        if qualified_id in scopes:
            return scopes[qualified_id]
        qualified_id = qualified_id.rpartition("_")[0]
    return default


class ExecutionRegistry(dict):
    """Keep the root registry available alongside linked group registries."""

    def __init__(self, root, linked):
        super().__init__(root)
        self.linked = linked


def node_registry(registry, node):
    if isinstance(registry, ExecutionRegistry):
        return scope_at(registry.linked, node.get("qualified_id"), registry)
    return registry
