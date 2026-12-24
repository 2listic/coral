#include "coral.h"
#include "coral_plugin.h"

#include <functional>

CORAL_PLUGIN_EXPORT const char *
coral_plugin_name()
{
  return "manual_scale";
}

CORAL_PLUGIN_EXPORT int
coral_load_plugin(const char *, const CoralLogger *)
{
  coral::NodeObject::register_elementary_type<int>();
  const std::function<int(const int &)> twice = [](const int &value) {
    return 2 * value;
  };
  coral::NodeObject::register_function(twice, {"manual_twice", "result", "value"});
  return 0;
}

CORAL_PLUGIN_EXPORT void
coral_unload_plugin()
{}
