cmake_minimum_required(VERSION 3.20)
project(coral_manual_plugin LANGUAGES CXX)

find_package(coral CONFIG REQUIRED)
add_library(coral_manual_plugin MODULE scale.cc)
target_link_libraries(coral_manual_plugin PRIVATE coral::core)
