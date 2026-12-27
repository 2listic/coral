---
title: Inspect datasets with Coral Visualizer
description: Load a dataset, explore fields, use selections or filters and export a result.
---

## Set up the viewer and data directory

Coral Visualizer runs a browser interface backed by ParaView and Trame.
Start with the prebuilt container or follow the
[conda, Docker and Apptainer setup](https://github.com/2listic/coral-visualizer#installation).
For local inspection on the default port, from a directory containing a
`data/` folder run the container with that directory mounted as its viewer data root.

```sh
docker run --rm -p 127.0.0.1:8008:8080 \
  --user "$(id -u):$(id -g)" -v "$PWD/data:/deploy/data" \
  ghcr.io/2listic/coral-visualizer:main
```

Use the image tag from your deployment for repeated comparisons. Open
`http://127.0.0.1:8008/` and load a small file such as one of the
[viewer example datasets](https://github.com/2listic/coral-visualizer/tree/main/data).
Check that the server, rather than only the local desktop, can read all dataset files.

For a dedicated GPU host, [map a shared scratch directory](/manual/backend/scientific-computing/#4-open-the-field-on-the-visualization-server) and open a small VTU file from a run before trying parallel collections.

## Inspect a run

1. Open a file in the viewer or use the dataset action in Coral. Select it in the pipeline.
2. Choose a representation and an array to color by. Determine whether the field is point data or cell data and which component or magnitude the legend represents.
3. Fit the camera. Check the dataset's bounds, points and cells. For a time series, select a time and confirm the correct file was loaded.
4. Apply a supported filter and inspect its pipeline output independently. To compare cases, set the same array, component, color range and viewpoint across datasets.
5. Where editing is supported, start from a copy, select cells or points and inspect the selection count. Finish the edit, export the result and reopen it to check your changes.

VTK datasets and time or parallel collections have different dependencies.
A collection's entry file alone may open without the expected data if pieces
are missing. Keep the referenced files together. For scene data, use the
[mesh and scene walkthrough](/platform/guides/python-mesh-scene/) to test
the supported import case before depending on a complex scene.

## Prepare a mesh for a solver

Follow [the deal.II and ImmersX labs](/platform/guides/poisson-lab/) to edit a square or cube. The [2D recording](/platform/tutorials/?scope=all#mesh-2d) shows how to select edges. The [3D recording](/platform/tutorials/?scope=all#mesh-3d) shows how to grow a selection across one face. Both create a cell array for boundary IDs and use the Calculator for a point field. Save the filter result as a VTU and check it before running Poisson.

## See how a solid moves

Open the [4C solid at time 50](/manual/examples/visualizer/fourc-solid.vtu). Choose **Color by → displacement (Point)** and rotate the arc until both ends are visible. Color encodes the magnitude of the displacement at each original point.

![The reference mesh of the 4C solid, colored by displacement magnitude.](snapshot:fourc-displacement)

Choose **Filter → Warp by Vector**. Under **Properties → Default**, set **Scale Factor** and choose **Apply**. Zero restores the original coordinates, one gives the physical deformation and ten amplifies it for inspection. Keep the camera and color range fixed.

![At scale 10 the outer surface moves outward. The color bar still reports the physical displacement.](snapshot:fourc-warp)

Follow the [4C exercise](/platform/guides/fourc-solid/#compare-the-original-and-deformed-solid) to export and check the result, or [watch Warp by Vector](/platform/tutorials/?scope=all#warp-by-vector).

## Diagnose display problems

For a blank view check the loaded pipeline, array selection and camera. If
opening through Coral fails while standalone viewing works, check the viewer
URL, mapped root and relative path. A stale service process can stop responding
when no client is connected. Inspect the viewer logs before restarting. See
the [viewer troubleshooting guide](https://github.com/2listic/coral-visualizer#troubleshooting)
for container and rendering checks.
