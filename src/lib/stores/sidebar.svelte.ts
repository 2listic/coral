let isSideBarExpanded = $state(false)

export const sideBarState = {
  get isExpanded() {
    return isSideBarExpanded
  },
  expand() {
    isSideBarExpanded = true
  },
  toggle() {
    isSideBarExpanded = !isSideBarExpanded
  },
}
