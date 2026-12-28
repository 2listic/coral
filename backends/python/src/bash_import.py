"""Read the supported straight-line Bash subset as data, without a shell."""

import posixpath
import re

from executable_ports import compile_tree
from protocol import Error, configuration, reserved_executable_names
from workflow_source import Graph


def unsupported(message):
    raise Error("unsupported_bash", message)


def parse(source, args=(), *, remote=False):
    if "\0" in source or remote and ("\n" in source or "\r" in source):
        unsupported("Expected one command per line without NUL.")
    variables = {str(i): value for i, value in enumerate(args, 1)}
    budget = 1024 * 1024
    commands = []
    for number, line in enumerate(source.replace("\r\n", "\n").split("\n"), 1):
        def reject(message):
            unsupported(f"Line {number}: {message}")

        if not line.strip() or line.lstrip().startswith("#"):
            continue
        if not commands and line.strip() == "set -euo pipefail":
            continue
        assignment = re.match(r"[ \t]*([a-z][A-Za-z0-9_]*)=", line)
        i = assignment.end() if assignment else 0
        word, words, quote, directory = [], [], "", None
        started = bool(assignment)
        while i < len(line):
            c = line[i]
            i += 1
            separator = remote and line.startswith("&&", i - 1)
            if not quote and (c in " \t" or separator):
                if started:
                    words.append("".join(word))
                    word, started = [], False
                if separator:
                    if directory or len(words) != 2 or words[0] != "cd" or not words[1] or words[1].startswith("-"):
                        reject("Use cd DIRECTORY && COMMAND over SSH.")
                    directory, words = words[1], []
                    i += 1
                continue
            if not started and c == "#":
                break
            started = True
            if c == quote:
                quote = ""
            elif not quote and c in "'\"":
                quote = c
            elif quote == "'":
                word.append(c)
            elif c == "\\":
                if i == len(line) or quote and line[i] not in '$"\\\x60':
                    reject("Unsupported escape or line continuation.")
                word.append(line[i])
                i += 1
            elif c == "$" and quote == '"':
                match = VARIABLE.match(line, i)
                if not match:
                    reject("Use a quoted variable or positional argument.")
                name = match[1] or match[2]
                if name not in variables:
                    reject(f"Missing variable or argument {name}.")
                budget -= len(variables[name])
                if budget < 0:
                    reject("Expanded script exceeds 1 MiB.")
                word.append(variables[name])
                i = match.end()
            elif c == "\x60" or not quote and not re.fullmatch(r"[a-zA-Z0-9_./:+,@%=-]", c):
                reject("Use literal words or quoted variables.")
            else:
                word.append(c)
        if quote:
            reject("Unclosed quote.")
        if started:
            words.append("".join(word))
        if assignment:
            if len(words) != 1:
                reject("Use a separate line for each assignment.")
            variables[assignment[1]] = words[0]
        else:
            if not words or not words[0] or not words[0].startswith("/") and "=" in words[0]:
                reject("Expected an executable.")
            if len(commands) >= 128:
                reject("Too many commands.")
            commands.append((number, words, directory))
    if not commands:
        unsupported("No executable commands found.")
    return commands


VARIABLE = re.compile(r"([a-zA-Z_]\w*|[1-9])|\{([a-zA-Z_]\w*|[1-9][0-9]*)\}", re.ASCII)


def absolute(path, label):
    if not path or not path.startswith("/") or re.search(r"[{}\0\r\n]", path):
        unsupported(f"Supply an absolute path for {label}.")
    return path


def launch(words, options):
    if words[0] not in ("ssh", "/usr/bin/ssh"):
        return "", "", absolute(options.get("local_workdir"), "local_workdir"), words
    host = re.fullmatch(r"(?:([\w][\w.-]*)@)?([A-Za-z0-9][\w.-]*)", words[1], re.ASCII) if len(words) == 3 else None
    if not host:
        unsupported("Use ssh [user@]host 'cd /work && /absolute/program args' without SSH options.")
    _, command, directory = parse(words[2], remote=True)[0]
    if not directory or not directory.startswith("/"):
        home = absolute(options.get("remote_home"), "remote_home")
        directory = posixpath.join(home, directory) if directory else home
    return host[2], host[1] or "", absolute(directory, "remote working directory"), command


def allocate(name, used):
    name = re.sub(r"[^a-zA-Z0-9_-]", "_", name)
    base = (name if name[:1].isalpha() else "node_" + name)[:60]
    key, index = base, 2
    while key in used:
        key = f"{base}_{index}"
        index += 1
    used.add(key)
    return key


def propose(commands, options, profile):
    hosts, host_names = {}, set(profile.hosts)
    names = reserved_executable_names(profile)
    edits, registry = [], {}
    graph = Graph(registry)
    previous = None
    for _, words, _ in commands:
        address, user, directory, command = launch(words, options)
        binary = absolute(command[0], "executable")
        if not posixpath.basename(binary) or any(re.search(r"[{}\0\r\n]", arg) for arg in command[1:]):
            unsupported("Expected a program path and plain arguments without backend placeholders.")
        identity = (address, user, directory)
        if identity not in hosts:
            hosts[identity] = allocate(address or "local", host_names)
            entry = {"connection": "SSH" if address else "Local", "root": directory,
                     "directories": {"workdir": directory, "rundir": directory.rstrip("/") + "/.coral-runs"}}
            if address:
                entry["address"] = address
            if user:
                entry["ssh"] = {"user": user}
            edits.append({"action": "add", "path": ["Hosts", hosts[identity]], "entry": compile_tree(entry)})
        key = allocate(posixpath.basename(binary), names)
        kind = "orchestrator::" + key
        argv, config = ["-C", "{workdir}", binary], {}
        for i, arg in enumerate(command[1:], 1):
            if arg.startswith("-"):
                argv.append(arg)
            else:
                config[f"arg{i}"] = arg
                argv.append("{config.arg" + str(i) + "}")
        entry = {"kind": "General executable", "target": hosts[identity], "node_id": key, "binary": "/usr/bin/env",
                 "dependency_ports": True, "argv": {str(i): arg for i, arg in enumerate(argv)}, "config": config}
        edits.append({"action": "add", "path": ["Executables", key], "entry": compile_tree(entry)})
        if len(edits) > 100:
            unsupported("Split the proposal into batches of at most 100 additions.")
        registry[kind] = {
            "inputs": {"After": {"name": "After", "type": "orchestrator::dependency", "max_connections": None}},
            "outputs": {"Completed": {"name": "Completed", "type": "orchestrator::dependency"}},
        }
        node = graph.add(kind, configuration=config)
        if previous is not None:
            graph.connect(previous, "Completed", node, "After")
        previous = node
    # Check the combined draft without registering plugins or touching the profile.
    draft = {**profile.tree, "Hosts": dict(profile.tree["Hosts"]),
             "Executables": dict(profile.tree["Executables"])}
    for edit in edits:
        section, key = edit["path"]
        draft[section][key] = edit["entry"]
    configuration(draft)
    return {"document": graph.document(), "edits": edits, "notes": [
        "Review names and paths before applying these additions. Each host needs /usr/bin/env -C and writable .coral-runs.",
        "Commands run in sequence. Review file dependencies, transfers and publication separately.",
    ]}


def template(target):
    if (target.ssh or target.scheduler != "none" or target.delegated or target.script_directory
            or target.instance_argv or target.mpi_enabled == "true" or target.environment
            or not target.argv or not target.binary.startswith("/")):
        return None
    fields, ports = [], set()
    for arg in target.argv:
        match = re.fullmatch(r"\{(config\.|inputs\.|outputs\.|input:|output:)([a-zA-Z_]\w*)\}", arg, re.ASCII)
        if not match:
            if "{" in arg or "}" in arg:
                return None
            fields.append(arg)
            continue
        prefix, key = match.groups()
        side = prefix.rstrip(".:").removesuffix("s")
        dynamic = prefix.endswith(":")
        if side == "config":
            default = target.configuration_defaults.get(key, {}).get("value")
            if default is None or re.search(r"[{}\0\r\n]", default):
                return None
            port = {}
        else:
            port = target.interface[side + "s"].get(key, {})
            if dynamic:
                if not target.instance_file_ports or port:
                    return None
            elif port.get("type") != "orchestrator::file":
                return None
            ports.add((side, key))
        fields.append((side, key, dynamic, port.get("path")))
    if any((side[:-1], key) not in ports for side, entries in target.interface.items() for key in entries):
        return None
    return fields if any(side == "output" for side, _ in ports) else None


def registered(commands, config, registry):
    programs = [(kind, target, fields) for kind, target in config.targets.items()
                if kind in registry and (fields := template(target))]
    graph = Graph(registry)
    files, hosts = {}, set()
    steps = []
    for number, words, _ in commands:
        binary, *args = words
        matches = [(kind, target, fields) for kind, target, fields in programs
                   if binary in (target.binary, posixpath.basename(target.binary)) and len(args) == len(fields)
                   and all(arg == field if isinstance(field, str) else not field[3] or field[3] == arg
                           for field, arg in zip(fields, args))]
        if len(matches) != 1:
            reason = "ambiguous" if matches else "no matching"
            unsupported(f"Line {number}: {reason} local file command for {binary}.")
        kind, target, fields = matches[0]
        hosts.add(target.host_name)
        if len(hosts) > 1:
            unsupported("Use one local host for the entire pipeline.")
        values = {"input": {}, "output": {}, "config": {}}
        settings = {}
        for field, arg in zip(fields, args):
            if isinstance(field, str):
                continue
            side, key, dynamic, _ = field
            if key in values[side] and values[side][key] != arg:
                unsupported(f"Line {number}: conflicting values for {key}.")
            if side != "config" and (arg in ("", ".", "..") or arg.startswith("-") or "/" in arg or "\\" in arg):
                raise Error("unsupported_file", "Use a single relative file name without a leading dash.")
            if re.search(r"[{}\0\n\r]", arg):
                unsupported(f"Line {number}: expected plain text for {key}.")
            if dynamic and key not in values[side]:
                settings.setdefault("file_" + side + "s", []).append({"id": key, "port_id": key})
            values[side][key] = arg
        if values["config"]:
            settings["configuration"] = values["config"]
        steps.append((graph.add(kind, **settings), target.name, values))

    for stage, target, values in steps:
        for side in ("input", "output"):
            for port, path in values[side].items():
                if side == "output" and path in files:
                    unsupported(f"Cannot overwrite or reuse {path} as an output.")
                if path not in files:
                    settings = {"target": target, "path": path, "location": "workdir" if side == "input" else "rundir",
                                "input_file": False, "output_file": False}
                    files[path] = graph.add("orchestrator::LocalFile", name=path, configuration=settings)
                file = files[path]
                graph.nodes[file]["configuration"][side + "_file"] = True
                if side == "input":
                    graph.connect(file, "Read by", stage, port)
                else:
                    graph.connect(stage, port, file, "Produced by")
    return {"document": graph.document(), "registry_digest": registry["__backend"]["registry_digest"],
            "inputs": [p for p, k in files.items() if not graph.nodes[k]["configuration"]["output_file"]],
            "outputs": [p for p, k in files.items() if graph.nodes[k]["configuration"]["output_file"]],
            "notes": ["Only declared file dependencies impose ordering. Review the graph before submitting it."]}


def translate(source, args, options, config, discover):
    commands = parse(source, args)
    if options.get("mode") == "propose" and options.keys() <= {"mode", "remote_home", "local_workdir"}:
        return propose(commands, options, config)
    if options.get("mode", "registered") == "registered" and options.keys() <= {"mode"}:
        return registered(commands, config, discover())
    unsupported("Choose registered or propose mode and supply only supported options.")
