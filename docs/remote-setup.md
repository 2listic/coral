# Prepare a remote execution host

Keep Coral Desktop and the Python orchestrator on your workstation. The
orchestrator opens SSH connections to the execution host. For a complete
example with two solver installations and a shared GPU viewer, see
[From a laptop to a cluster](../site/src/content/docs/manual/backend/scientific-computing.md).

## Check access before editing the profile

From the machine running the orchestrator, verify the login host's identity
with your site and check that the execution account can run unattended SSH
commands under site policy. Use the same user, port and identity you intend
to configure. The following read-only checks assume a Slurm site.

```sh
ssh -o BatchMode=yes alex@login.a.example.org \
  'hostname && command -v python3 && command -v sbatch && command -v squeue && sinfo'
```

For a failure here, check the VPN, SSH agent, host keys and site login policy.
If the backend runs inside a container, test from that container. Its
`localhost` and credential paths belong to the container.

## Configure one execution site

1. In **Frontend Settings** select the Python orchestrator and a configuration file. In **Backend Settings → General** set **Run records directory** (`runs_directory`) to a persistent local directory for the orchestrator.
2. Under **Execution environments** (`Hosts`), add `cluster_a` with `connection` set to `SSH`, `address` set to the login host, `ssh.user` to your account and `ssh.port` to the SSH service port. Optional `identity_file` and `known_hosts_file` paths under `ssh` belong to the orchestrator.
3. Choose an absolute `root` on shared scratch. Use the default `work` and `runs` subdirectories or override `directories.workdir` and `directories.rundir`. Within an allocation check both the login and compute nodes see the same test file. Verify the account can create a stage directory and that the job environment finds the program and libraries.
4. Under `slurm_profiles`, add a profile named `batch` and choose `partition`, `nodes` and `time_limit`. Confirm the MPI launcher with your site if your solver uses MPI.
5. Under **Programs** (`Executables`), choose **General executable**, set `target` to `cluster_a` and `slurm_profile` to `batch`. Omitting the profile runs the program on the SSH host itself. Set `binary` to the remote absolute path, declare arguments and ports, then check the draft and **Save to backend settings**. Confirm that the program appears in the palette.

## Check an actual allocation

Validate a small workflow, then choose **Run** once. Check `squeue -j JOB_ID`
and the stage log. A successful SSH probe alone cannot verify the environment
on compute nodes. Check the expected file and its contents before increasing
the rank count. To display remote data, configure `directories.visualizer_root` and
`visualizer_url` on the producing host and verify the viewer can read the
same subtree.

See [host settings](../backends/python/README.md#hosts-and-executables),
[an executable over SSH](run-executable-remote.md) or the
[isolated Docker lab](run-coral-docker.md).
