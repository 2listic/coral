---
title: What is Coral?
description: See how Coral connects programs you already use, from a single calculation on a laptop to a shared dashboard for a simulation running on a cluster.
---

<!-- readme -->
**Coral is a visual environment for building, running and sharing computational workflows.**
Connect programs, scripts and scientific libraries on a canvas. Follow the data
from one calculation to the next. Give a colleague a dashboard where they can
choose inputs, run the calculation and explore the results.

Your code still performs the computation. Coral makes the steps, their
settings and the connections between them visible. Each box on the canvas
is a **node**. It can represent a value, a file, an operation or even an
entire workflow.

## Why make a workflow visible?

Suppose a colleague sends you a new thermal scan of a circuit board. You
already have scripts that compare temperatures at idle and under load, find
hot spots and draw a map. Your colleague wants to know whether raising the
detection threshold will change the temperature profile.

![Prepare computes the temperature rise. Profile reads it directly. The threshold affects Segment, which sends the detected regions to Render.](../../../assets/intro/thermal.svg)

Follow the arrows. **Profile** reads the temperature rise directly.
**Segment** uses the threshold to decide which regions to keep. **Render**
needs both the temperature rise and those regions. Changing the threshold
can change the labels on the map while leaving the profile identical.
<!-- /readme -->

A shell script may already run all four steps. The useful part of drawing
them is that someone who has never read the script can now explain a result,
locate the step that produced it and see which other results a change could
affect. A developer can still open the program that implements each step.

That is the design principle behind Coral. **Explain complexity. Don’t hide it.**

## Two views of the same calculation

A **workflow** describes the steps, their settings and how they exchange
data. In the **graph editor** below, four nodes run programs and five
represent files. The small squares on a node are **ports**.
A line between compatible ports is a connection, also called an **edge**.

![The thermal workflow after a successful run. Follow Rise to Profile, Segment and Render. The Regions file supplies the second input to Render.](snapshot:thermal-graph)

The **dashboard** presents selected parts of that graph. Its author exposes
the scan, the two detection settings and the contour switch, then adds a run
button, a chart and a map. The person inspecting a board can repeat the
analysis without editing a connection.

![Board A in the dashboard. The chart plots the mean and peak temperature rise in each column. The map labels the two regions that pass the area filter.](snapshot:thermal-dashboard)

## How to read a result

A **run** is one execution of the workflow with a particular set of inputs
and settings. In the dashboard above, the tallest peak in the orange curve
comes from one bright pixel on the right of the map. Why doesn’t it have a
label?

Each pixel in this synthetic scan covers 1 mm². The minimum area is 6 mm²,
so an isolated pixel fails the area test even when it is the hottest point.
Lower the minimum to 1 mm² and that pixel earns a label. The measurement
itself has stayed the same.

<!-- readme -->
### One scan, two runs

At 42 mm, a single pixel has warmed by 19 K. It sets the peak for its
column, but contributes just one of 32 readings to the mean.

![Board A column profile. Two broad peaks at 14 and 33 mm appear in both curves. A narrow spike at 42 mm barely changes the mean.](../../../assets/intro/profile.svg)

Keep the minimum area at 6 mm². At a temperature rise of 8 K, two regions
qualify. Raise the threshold to 11 K and only one qualifies. The two runs
produce identical `profile.csv` files.

![Board A has regions of 75 and 17 square millimetres at 8 K. At 11 K one region of 33 square millimetres remains.](../../../assets/intro/areas.svg)

[Build the thermal dashboard](/manual/backend/thermal-dashboard/) to run all
four programs locally and check the CSV files and heat map yourself.
<!-- /readme -->

The distinction between the workflow and a run matters when you share the
answer. A colleague needs the scan and the settings to reproduce it. Save
the workflow, keep the input data and record the software versions. The run
ID helps you find the logs and outputs for that particular experiment.

## From one function to a virtual human

You choose how much detail a node represents. With a suitable deal.II plugin
you can generate a disk mesh, refine it and inspect the result as separate
operations. If you already have a Poisson solver, a single node can launch
the whole solver. What matters at the boundary is which data goes in and
what comes out.

<!-- readme -->
### Reuse a group of steps

Group several steps into a **subnetwork** and expose the ports other steps
need. You can embed a copy in the parent workflow or link to a separate file
that a colleague maintains and tests independently.

![The dealii-X Virtual Human workflow. Follow the connections from Heart to the circulation and lung models, then to the smaller-scale models on the right.](../../../assets/intro/coral-workflow.png)

In the [dealii-X Virtual Human application](https://www.dealii-x.eu/), a researcher studying the lungs
can follow the input from the heart model, then open the lung dashboard to
inspect a specific quantity. The plots below show volume and air pressure
for one lobe. The prepared previews let you explore the interface before
running the simulations.

![The lung dashboard shows material parameters, an anatomical preview and time series of volume and air pressure for lobe 5.](../../../assets/intro/coral-lungs.png)

## What happens when you choose Run?

**Coral Platform** provides the editor and dashboard. The connected
**backend** tells the editor which nodes, ports, parameters and actions it
supports. That is why two installations can offer different palettes.

![The editor submits a workflow to the Python orchestrator. It launches programs or delegates graphs to Coral C++ and Coral Python, and reports status and results.](../../../assets/intro/execution.svg)

The **Python orchestrator** included with Coral runs executables **locally
or remotely over SSH**. It can launch a program directly or submit it to
**Slurm**. Both routes support **serial and MPI execution**.
<!-- /readme -->

In the graph editor, **Run** submits the workflow immediately. The
orchestrator checks it before starting work. A valid submission may consume
cluster time. To check the setup first, choose **Validate** and decline any
offer to start a partial run.

### How your code fits in

- **An executable or script** can exchange arguments and files. Register its
  command and describe the inputs and outputs. A Python script or Bash
  script can participate this way without a runtime plugin.
- **A library** can expose individual functions through a [Coral C++
  plugin](/manual/components/cpp/) or [Coral Python](/manual/components/python/).
  The orchestrator can delegate a graph of typed operations to that runtime.
- **An existing execution service** can integrate with the editor by
  implementing the [workflow contract](/manual/extend/backend-contract/).
  Its capabilities determine which operations are available.

<!-- readme -->
## Where the computation runs

Test a small case on your laptop. For a larger case, select the installation
of the solver on the cluster. Keep the orchestrator on the laptop and the
large datasets on shared storage. A GPU server running **Coral Visualizer**
can read the solution directly when it sees the same files as the compute
nodes.

![The laptop submits work over SSH. Slurm starts MPI ranks that write to shared scratch. The visualization server reads the files there and serves the view over HTTPS.](../../../assets/cluster-workflow.svg)

[From a laptop to a cluster](/manual/backend/scientific-computing/) shows how
to set up both targets, check a small solution and open a remote dataset.
<!-- /readme -->

Shared storage and a configured viewer are what make this arrangement
possible. When hosts have separate filesystems, plan which inputs and
outputs must travel between them. The optional **Coral Remote Server**
manages accounts and shared projects. You can submit a job over SSH without
setting up a project server.

### Who can change the workflow?

A developer makes a solver available. A workflow author connects it to data
preparation and analysis. A dashboard designer chooses which parameters to
expose. A colleague runs the resulting application. One person can do all
four jobs, or a team can divide them.

<!-- readme -->
### Ask the assistant about a workflow

In Coral Desktop, the optional **AI Assistant** uses Pi and Coral’s Model
Context Protocol (MCP) tools. Ask it to explain the dependencies of a node
or propose a change. Inspect the proposed connections before choosing
**Apply to workflow**. Tools with permission to administer the backend can
change settings separately. Review [assistant permissions](/manual/platform/assistant/)
before using them with a shared configuration.
<!-- /readme -->

### Where to start

[Try the browser demo](/manual/platform/browser/) for a simulated run,
[connect a program you already use](/platform/guides/run-executable-local/)
or [choose a task in the manual](/manual/).
