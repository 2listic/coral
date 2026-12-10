cmake_minimum_required(VERSION 3.16)

if(CMAKE_SOURCE_DIR STREQUAL CMAKE_CURRENT_SOURCE_DIR)
  project(coral_gui LANGUAGES CXX)
endif()

option(CORAL_GUI_BUILD_EDITOR "Build the node editor (registry-driven)." ON)
option(CORAL_GUI_BUILD_MANIPULATOR "Build the VTK-based manipulator." ON)

if(CORAL_GUI_BUILD_EDITOR OR CORAL_GUI_BUILD_MANIPULATOR)
  list(PREPEND CMAKE_MODULE_PATH
    "${CMAKE_CURRENT_LIST_DIR}/editor/imgui-node-editor/examples/cmake")
  # Fetch the exact revision supported by the node editor, including after
  # its upstream layout branch is rebased.
  include(FetchContent)
  FetchContent_Declare(imgui
    URL https://codeload.github.com/thedmd/imgui/tar.gz/b085dd8feac1595915d85243b5515af34a10a394
    URL_HASH SHA256=367832c252ac21df0d733a11cb55c433086587a6ad4329b4b774974e96956291)
  find_package(imgui REQUIRED MODULE)
  FetchContent_GetProperties(imgui SOURCE_DIR _imgui_root)
  set(_imgui_impl_root "${_imgui_root}/backends")
endif()

if(CORAL_GUI_BUILD_EDITOR)
  add_subdirectory(editor)
endif()

if(CORAL_GUI_BUILD_MANIPULATOR)
  if(EXISTS "${CMAKE_CURRENT_LIST_DIR}/manipulator/CMakeLists.txt")
    add_subdirectory(manipulator)
  else()
    message(WARNING
      "CORAL_GUI_BUILD_MANIPULATOR is ON, but gui/manipulator has no CMakeLists.txt; skipping.")
  endif()
endif()
