"""Render a 2D CORAL input mesh or its sample solution as a PNG."""

import argparse

import matplotlib

matplotlib.use("Agg")

from matplotlib import pyplot as plt
from matplotlib.collections import PolyCollection
from vtkmodules.util.numpy_support import vtk_to_numpy
from vtkmodules.vtkIOXML import vtkXMLUnstructuredGridReader

from populate_field import read_grid


def read_solution(path):
    reader = vtkXMLUnstructuredGridReader()
    reader.SetFileName(path)
    reader.Update()
    grid = reader.GetOutput()
    samples = grid.GetPointData().GetArray("sample")
    if reader.GetErrorCode() or grid.GetNumberOfCells() == 0 or samples is None:
        raise ValueError(f"{path}: expected a nonempty VTU grid with point field 'sample'")
    return grid, vtk_to_numpy(samples)


def cell_vertices(grid):
    for index in range(grid.GetNumberOfCells()):
        cell = grid.GetCell(index)
        if cell.GetCellDimension() != 2:
            raise ValueError("The mesh preview requires a 2D grid")
        # Follow the cell edges, including VTK pixels whose point order differs
        # from their perimeter order.
        yield [cell.GetEdge(edge).GetPointId(0) for edge in range(cell.GetNumberOfEdges())]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("kind", choices=("mesh", "solution"))
    parser.add_argument("input")
    parser.add_argument("output")
    args = parser.parse_args()
    figure, axes = plt.subplots(figsize=(6, 5), layout="constrained")
    if args.kind == "mesh":
        grid = read_grid(args.input)
        points = vtk_to_numpy(grid.GetPoints().GetData())[:, :2]
        cells = [points[vertices] for vertices in cell_vertices(grid)]
        axes.add_collection(PolyCollection(cells, facecolors="none", edgecolors="#254e73", linewidths=0.45))
        axes.autoscale_view()
        axes.set_title(f"Input mesh · {grid.GetNumberOfCells()} cells")
    else:
        grid, samples = read_solution(args.input)
        points = vtk_to_numpy(grid.GetPoints().GetData())[:, :2]
        triangles = [
            (vertices[0], vertices[offset], vertices[offset + 1])
            for vertices in cell_vertices(grid)
            for offset in range(1, len(vertices) - 1)
        ]
        image = axes.tripcolor(points[:, 0], points[:, 1], triangles, samples, shading="gouraud")
        figure.colorbar(image, ax=axes, label="sample")
        axes.set_title("Sample solution · x + 2y")
    axes.set(xlabel="x", ylabel="y", aspect="equal")
    figure.savefig(args.output, dpi=120)


if __name__ == "__main__":
    main()
