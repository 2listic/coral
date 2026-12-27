"""Convert one ADAN56 terminal pressure into a scalar-transfer test parameter file."""
import argparse
import csv
from math import isfinite
from pathlib import Path


def last_pressure(terminal_trace, boundary):
    with terminal_trace.open(newline="") as stream:
        samples = [
            (float(row["time_s"]), float(row["pressure_Pa"]))
            for row in csv.DictReader(stream)
            if int(row["boundary_id"]) == boundary
        ]
    if not samples or not all(isfinite(time) and isfinite(value) for time, value in samples):
        raise ValueError(f"boundary {boundary} has no usable pressure samples")
    time, pressure = max(samples, key=lambda row: row[0])
    if sum(sample_time == time for sample_time, _ in samples) != 1:
        raise ValueError(f"boundary {boundary} repeats the latest sample at {time} s")
    return time, pressure


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("terminal_trace", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--boundary", type=int, default=31)
    args = parser.parse_args()
    time, pressure = last_pressure(args.terminal_trace, args.boundary)
    # The transfer test solves a dimensionless constant Dirichlet problem.
    boundary_value = pressure / 10000.0
    args.output.write_text(f"""subsection ImmersX Coral Poisson
  set Dirichlet boundary ids = 0
  set FE degree = 1
  set Output directory = output
  set Output name = boundary_pressure
  set Output results also before solving = false
  subsection Dirichlet boundary conditions
    set Function expression = {boundary_value:.17g}
    set Variable names = x,y,t
  end
  subsection Domain
    set Grid generator = hyper_cube
    set Grid generator arguments = -1: 1: false
    set Initial refinement = 1
    set Triangulation type = distributed
  end
  subsection Refinement and remeshing
    set Number of refinement cycles = 1
    set Strategy = global
  end
  subsection Right hand side
    set Function expression = 0
    set Variable names = x,y,t
  end
end
""", encoding="utf-8")
    print(f"boundary {args.boundary}, t={time:g} s, p={pressure:g} Pa, scalar={boundary_value:g}")


if __name__ == "__main__":
    main()
