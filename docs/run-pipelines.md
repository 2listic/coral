# Run a multi-stage workflow

1. Select the workflow service and profile in **Frontend Settings**. The palette lists the stages available on that installation.
2. Place the stages on the canvas. Open a stage's gear to set its configuration and any instance ports offered by the registry.
3. Connect named outputs to compatible inputs. For file handoffs, connect the producer and consumers through a File node when the backend provides one. The Python backend also offers dependency ports for ordering stages.
4. Save the workflow, then choose **Run → Validate**. Submit with **Run new job** and open the job table for stage status, logs and results.

The same saved document is used for validation and submission. The backend profile selects where stages run and how to schedule them.

[Python backend examples](../tools/orchestrator/README.md) · [File handoffs](parameter-files-in-runs.md)
