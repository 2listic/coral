from coral_core import Plugin

plugin = Plugin()


@plugin.function
def manual_twice(value: int) -> int:
    """Double the integer supplied by the graph."""
    return 2 * value
