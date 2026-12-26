# Unified node

[UnifiedNode.svelte](../../src/lib/components/nodes/UnifiedNode.svelte) draws every node of the graph canvas except pipeline stages: concrete registry entries, literals, parameter-file nodes, subnetworks and overload families. Its border colour comes from the node type (`nodeColors` in [nodeTypes.ts](../../src/lib/types/nodeTypes.ts)), or `PARAMETER_FILE_COLOR` for a parameter-file node.

<!-- github-only -->

```
┌──────────────────────────────────────────────┐
│ ID 13        Weak term          [✎][ⓘ][🗑]   │  header: name, buttons
│        (5 variants) [Choose variant ▾]       │  status row, families only
├──────────────────────────────────────────────┤
●  rhs / trial_gradient / trial                │  port grid: one row per port,
│  Function<2>                                 │  inputs left, outputs right
│  Observable<2,2,Scalar,gradient>             │
│                                   output    ●│
│                             KnownTerm<2,2,…> │
├──────────────────────────────────────────────┤
│  [ value ]                                   │  literals only
└──────────────────────────────────────────────┘
```

<!-- /github-only -->

<!-- figure: unified-node-overload | A Triangulation node with the variant count and Choose variant selector beneath its header. -->

## Build a group from the inside

Choose **Add empty group** on the canvas, enter its name, then open the group.
Add its nodes and connections there. Double-click the child handles you want
to expose and choose **Back** to wire the group on the parent canvas. Groups
can contain other groups and can be saved while empty.

When you import a native CORAL network, the editor exposes its free ports
once, using the active registry. Double-click a marked port to hide it.
A connection or exposure in the parent locks the mark until you remove
that connection or exposure. Saving and reopening preserves your choices.
Each group placed from the palette owns a separate copy of its workflow.

Expose a literal’s **value** input to edit it directly on the group. The field
is optional. Connecting a source displays its name and disables the field.
Disconnecting it restores the stored value. The same rule applies through
nested groups. For a linked workflow, editing this field updates the literal
in the linked file through the usual linked workflow save operation.

## Header

### Name

The title is [returnNodeName](../../src/lib/graph/canvasNodeUtils.ts):

<!-- diagram: How the editor chooses a node title -->
```mermaid
flowchart TD
  A{data.name set?} -- yes --> N1["formatSuggestedNodeName(name)"]
  A -- no --> C{subnetwork?}
  C -- yes --> N3["Subnetwork"]
  C -- no --> B{family?}
  B -- yes --> N2["formatSuggestedNodeName(display_name)"]
  B -- no --> N4["formatSuggestedNodeName(nodeOwnerDisplayName(entry))<br/>Class -> member"]
```

- A node dropped from the sidebar stores no `name`, so its title follows the registry until the user renames it with **Edit name**. A node created from a dragged edge stores the name picked in the connected-node list.
- [nodeOwnerDisplayName](../../src/lib/registry/nodePalette.ts) prefixes `nodePaletteDisplayName` with the class (`Class -> member`), except for constructors (including functions with `method_name: "create"`) and entries without `class_name`.
- `nodePaletteDisplayName` takes the first of: a literal's type; `display_name`; `method_name` without numeric template arguments, when the entry has `class_name` and `method_name`; for a method, its qualified `operation`, else `Class::method` from the type; `operation`; for a constructor, the class name; the type without numeric template arguments.
- For non-literals, an explicit `overload_group` takes precedence over grouping by class and method. The concrete IDs and their individual signatures remain available to MCP through `search_nodes` and `describe_node`.
- A family's `display_name` is set once, in [createOverloadNodeDefinition](../../src/lib/registry/overloadResolution.ts): the registry's `overload_group`, else the first variant's `nodeOwnerDisplayName`. The sidebar tile shows the same label.
- [formatSuggestedNodeName](../../src/lib/registry/nodePalette.ts) drops `ImmersX::`, turns `_` into spaces and capitalises the first letter.
- The title's tooltip is the node's C++ type. A family's own type is a placeholder (`frontend::overload<key>`), so its tooltip lists the types of its remaining variants, one per line.
- Configured values can appear as input or output ports when the registry or an explicit resource binding permits exposure.

### Buttons

| Node                                                           | Buttons                                                          |
| -------------------------------------------------------------- | ---------------------------------------------------------------- |
| Subnetwork                                                     | **Open subnetwork**, **Explode subnetwork**                      |
| Node with a configuration or an explicit parameter resource    | **Configure** gear, using the shared parameter tree              |
| String literal naming a `.vtu`, `.pvtu`, `.pvd` or `.vtk` file | **Open VTK file in visualizer** (cube)                           |
| Any node but a subnetwork                                      | **Edit name**                                                    |
| Every node                                                     | **Show node definition** (the node's `data` as JSON), **Delete** |

The backend handles resource access, parameter file formats and materialization. A stage that generates a configuration file uses an ordinary file output.

## Overload families

A family is a frontend-only node (`node_type: overload`) that stands for two or more registry entries sharing a [nodePaletteKey](../../src/lib/registry/nodePalette.ts), its variants, held in `candidates`. Its ports are the union of the variants' ports, built by `overloadInterfaceForCandidates`: argument names joined with " / ", types with " | ". A family is never saved: every exit from the canvas writes its one remaining variant instead.

### Status

The variants a family can still be are computed from the graph, never stored. All family nodes read one resolution of the whole canvas, [overloadResolution.svelte.ts](../../src/lib/stores/overloadResolution.svelte.ts), through `getOverloadCandidates(id)`. It reruns `resolveOverloadGraph` only when a node's `data` or the connections change; a drag or a selection keeps the previous result.

<!-- diagram: How connections and explicit choices change the overload state -->
```mermaid
stateDiagram-v2
  [*] --> unresolved: dropped
  unresolved --> partially_constrained: an edge rules out some variants
  partially_constrained --> resolved: one variant left
  unresolved --> resolved: one variant left
  resolved --> partially_constrained: edge removed
  resolved --> unresolved: edge removed
  resolved --> finalized: Finalize
  unresolved --> finalized: Choose variant
  partially_constrained --> finalized: Choose variant
  finalized --> unresolved: Show variants
  finalized --> partially_constrained: Show variants
  finalized --> resolved: Show variants
```

- [overloadStatus](../../src/lib/registry/overloadResolution.ts) names the state from the number of remaining variants; `finalized` is the node's own flag. **Show variants** leads to whichever state the edges give.
- `invalid` (no variant left) is a status `overloadStatus` can return, but [isValidConnection](../../src/lib/graph/connectionsValidation.ts) resolves the graph with the proposed edge added and refuses an edge that would leave a family without variants, so the canvas does not reach it.

| Status                  | Chip                    | Colour        |
| ----------------------- | ----------------------- | ------------- |
| `unresolved`            | "n variants"            | neutral       |
| `partially_constrained` | "n variants remain"     | neutral       |
| `resolved`              | "resolved"              | green outline |
| `finalized`             | "finalized"             | green, filled |
| `invalid`               | "no compatible variant" | red           |

### Actions

The status row shows one action next to the chip:

- **Finalize**, when one variant is left: pins the family to it.
- **Choose variant**, when two or more are left: a dropdown of the remaining variants; picking one pins the family to it, and the connected families narrow to fit it. Options are labelled by [variantLabels](../../src/lib/registry/nodePalette.ts): each variant's `variant_name`, else its type without a signature key's `::std::function<…>` suffix, else its full type when two labels would be the same.
- **Show variants**, on a finalized family: releases it.

Pinning merges [finalizeOverloadNode](../../src/lib/registry/overloadResolution.ts) into the node: the variant's ports, `finalized: true` and `finalized_candidate_type`. Releasing merges `unfinalizeOverloadNode`: the union ports again. Each is one undoable edit. While finalized, [overloadCandidatesForNode](../../src/lib/registry/overloadResolution.ts) returns that variant only, to the resolution, the port types and the connected-node picker; the full `candidates` list stays on the node for **Show variants**.

### Leaving the canvas

[lowerOverloadFamilies](../../src/lib/registry/overloadResolution.ts) runs first in `parseGraphToProtocol` ([graphParser.ts](../../src/lib/graph/graphParser.ts)) and in `analyzeNetworkBoundary` ([networkNode.ts](../../src/lib/graph/networkNode.ts)). It replaces each family with its one remaining variant, keeping the node's id, position, `name`, `value` and named configuration ports. This covers save, run, download, adding the canvas as a pipeline stage, and creating, leaving or renaming a subnetwork.

It throws `UnresolvedOverloadError` when a family has more or fewer than one variant left, or when an edge on a family fits none of its variants. The message names the family and, when they all have one, its variants' `variant_name`; each caller prefixes it with the refused action ("Cannot export graph", "Cannot leave the subnetwork", …).

## Ports and handles

`buildArgumentPortRows` gives each port a grid row: inputs in order; a passthrough output reuses its input's row; other outputs take the next rows.

<!-- github-only -->

```
Initialize parameters                  Weak term
  row 0: parameter_1 ⇄ parameter_1       row 0: rhs / trial_gradient / trial   (input 0)
  row 1: parameter_bindings                  row 1: test / test_gradient          (input 1)
                                         row 2:                     output    (SELF)
```

<!-- /github-only -->

<!-- figure: unified-node-passthrough | The resolved Grid generator node shows the triangulation input and output on the same row, joined by the passthrough guide. -->

<!-- github-only -->

The port grid has three columns, and each handle lives inside its row:

```
 [ inputs: minmax(min-content,1fr) | guide: auto | outputs: minmax(min-content,1fr) ]

 ┌─17px─┬──────────────────┬─────────────────────────┬──────────────────┬─17px─┐
 ●      │ parameter_1      │ ---( ↔ passthrough )--- │      parameter_1 │      ●
 │      │ dealii::Param…   │                         │   dealii::Param… │      │
 └──────┴──────────────────┴─────────────────────────┴──────────────────┴──────┘
   the row reaches over padding + border (-17px); the handle (top: 50%) is centred on it
```

<!-- /github-only -->

- Each `<Handle>` sits in its `.port-label`, placed by `grid-row`. Rows stretch to the grid row, so a passthrough pair stays level. The guide column is 0 wide on a node without passthrough rows.
- Canvas handles use the published port ID. For example, `refine_global` forwards `triangulation` on both sides, while its second input is `n_refinements`. Exposure marks and locks include the direction so the two sides can be edited independently.
- Types are listed one per line and never break:
  - a family's input and output types come from `overloadInputTypes` / `overloadOutputTypes`: every variant's, or the finalized variant's only;
  - a SELF output's from [resolveOutputTypeCandidates](../../src/lib/graph/canvasNodeUtils.ts): its `output_type` when the entry has one, else its base types and its own type;
  - any other port's from its `argument.type`.
- A literal has handles but no labels: `1.25rem` rows (`.unlabelled`).
- Exposed configuration and parameter-file entries draw their rows and handles in [ConfigurationPorts.svelte](../../src/lib/components/nodes/ConfigurationPorts.svelte).

## Resolution passes

[resolveOverloadGraph](../../src/lib/registry/overloadResolution.ts) narrows every family on the canvas to the variants its edges allow:

<!-- diagram: How the editor narrows candidate sets until the graph stabilizes -->
```mermaid
flowchart TD
  S["states: family → its variants (the finalized one only)<br/>other node → itself"] --> P["next = copy of states"]
  P --> E["for each edge:<br/>pairs = compatibleCandidatePairs(edge, states)<br/>family ends: next ∩= pairs"]
  E --> Q{"next ≠ states?"}
  Q -- yes --> U["states = next"] --> P
  Q -- no --> R["edgeIssues: edges with no fitting pair<br/>candidatesByNodeId: families only"]
```

- A pair fits when one of the source handle's output types is compatible (`isTypeCompatible`) with the target handle's input type. A passthrough output adds the types arriving at its input, followed upstream; a cycle stops at a handle already on the path.
- Every edge of a pass reads the previous pass's sets, so the result does not depend on edge order. A narrowed family narrows its neighbours in the next pass, so one edge can resolve a chain of families. Sets only shrink, so the passes stop.
- Callers: the shared resolution behind the status row, `lowerOverloadFamilies`, and `isValidConnection`, which resolves the graph with the proposed edge added.
