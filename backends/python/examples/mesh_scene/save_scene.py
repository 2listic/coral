"""Save a ParaView scene colored by the sample point field."""
import argparse

from paraview.simple import ColorBy, CreateView, LegacyVTKReader, SaveState, Show


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dataset")
    parser.add_argument("output")
    args = parser.parse_args()
    source = LegacyVTKReader(registrationName="Sample field", FileNames=[args.dataset])
    source.UpdatePipeline()
    if "sample" not in source.PointData.keys():
        raise ValueError("The dataset has no sample point field")
    view = CreateView("RenderView")
    display = Show(source, view)
    ColorBy(display, ("POINTS", "sample"))
    view.ResetCamera()
    SaveState(args.output)


if __name__ == "__main__":
    main()
