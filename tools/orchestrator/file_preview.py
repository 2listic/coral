"""Resolve File labels, delegated tokens and parameter templates while authoring a graph."""

from types import SimpleNamespace

from file_ports import FILE_PORT, instance_file_declarations
from execution import Machine
from parameter_materialization import template_for
from public_registry import editor_tree
from parameter_file_edit import access_parameter_file
from protocol import Error, FILE_TYPES, FileBinding, file_location, file_target, relative_path, values


def peer_location(peer, default):
    if peer["type"] not in FILE_TYPES or peer.get("bound"):
        return None
    options = values(peer.get("configuration", {}))
    if not options.get("path"):
        return None
    path, location = file_location(options, default, "Connected File")
    return options, FileBinding("", path, location, False)


def preview_parameters(config, key, target, connections):
    inputs = connections["inputs"].get("template", [])
    outputs = connections["outputs"].get("Output files", [])
    destination_label = "{rundir}/" + target.parameter_file
    if outputs:
        destination = peer_location(outputs[0], "rundir")
        if destination:
            options, file = destination
            collection = options.get("workdir_collection")
            if collection:
                if not relative_path(collection) or file.location != "workdir":
                    raise Error("invalid_file", "A collection requires a workdir output and a relative directory")
                destination_label = f"{{workdir}}/{collection}/<run>/<stage>/{file.path}"
            else:
                destination_label = f"{{{file.location}}}/{file.path}"
        else:
            destination_label = "Resolved at execution"
    result = {"message": f"Parameter file destination: {destination_label}"}
    if inputs:
        notice = "Template resolved at execution. Edit explicit overrides here."
        source = peer_location(inputs[0], "workdir")
        if source:
            options, file = source
            if options.get("output_file") != "true" and file.location != "rundir":
                stage = SimpleNamespace(target=target, transfer=False, json_reader=False)
                try:
                    owner = file_target(config, inputs[0]["type"], file, options.get("target", "auto"), None, [stage]) or target
                    if owner.ssh != target.ssh:
                        raise Error("invalid_file", "Connect a Transfer between execution hosts")
                    tree = access_parameter_file(config, {
                        "operation": "read_parameters", "target_type": key,
                        "resource_id": f"{{{file.location}}}/{file.path}",
                    }, template_owner=owner)
                    result["inherited_configuration"] = {"parameters": editor_tree(tree["parameters"])}
                    notice = ""
                except Error as error:
                    notice = str(error)
        if notice:
            result["message"] += "\n" + notice
    else:
        defaults, _ = template_for(target, Machine(target))
        result["inherited_configuration"] = {"parameters": editor_tree(defaults)}
    return result


def delegated_references(target, connections):
    choices, valid = {}, set()
    for side in ("inputs", "outputs"):
        direction = side[:-1]
        entries = connections.get("file_" + side)
        declarations = (instance_file_declarations(side, entries) if entries is not None
                        else target.interface.get(side, {}))
        for port, declaration in declarations.items():
            if declaration["type"] != FILE_PORT:
                continue
            fixed = declaration.get("path")
            if fixed and side == "outputs":
                valid.add(f"{{output:{fixed}}}")
            for peer in connections[side].get(port, []):
                source = peer_location(peer, "workdir")
                path = source[1].path if source else None
                alias = declaration.get("alias") or path
                if not alias:
                    continue
                names = {name for name in (alias, path) if name}
                valid.update(f"{{{direction}:{name}}}" for name in names)
                if side == "inputs":
                    valid.update(f"{{input_dir:{name}}}" for name in names)
                token = f"{{{direction}:{alias}}}"
                choices[token] = direction.capitalize() + " · " + alias + (" — " + path if path and alias != path else "")
    return {"choices": [{"token": key, "label": label} for key, label in choices.items()], "valid": sorted(valid)}


def resolve_files(config, key, connections):
    target = config.targets.get(key)
    if target and target.parameter_generator:
        return preview_parameters(config, key, target, connections)
    if target and target.plugin:
        return delegated_references(target, connections)
    raise Error("unknown_file_target", "Select an installed target that offers a File preview")
