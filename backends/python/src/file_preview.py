"""Resolve File labels, delegated tokens and parameter templates while authoring a graph."""

from types import SimpleNamespace

from file_ports import FILE_PORT, instance_file_declarations
from execution import Machine
from parameter_materialization import (
    check_schema_output, parse_parameter_schema, parse_template,
    schema_preview, template_for, template_preview,
)
from parameter_file_edit import parameter_file_access
from protocol import Error, FILE_TYPES, FileBinding, file_location, file_target, relative_path, values


def peer_location(peer, default):
    if peer["type"] not in FILE_TYPES or peer.get("bound"):
        return None
    options = values(peer.get("configuration", {}))
    if not options.get("path"):
        return None
    path, location = file_location(options, default, "Connected File")
    return options, FileBinding("", path, location, False)


def connected_parameter_text(config, target, peer):
    source = peer_location(peer, "workdir")
    if source:
        options, file = source
        if options.get("output_file") != "true" and file.location != "rundir":
            stage = SimpleNamespace(target=target, transfer=False, json_reader=False)
            owner = file_target(config, peer["type"], file, options.get("target", "auto"), None, [stage]) or target
            if owner.ssh != target.ssh:
                raise Error("invalid_file", "Connect a Transfer between execution hosts")
            stored = parameter_file_access(owner, f"{{{file.location}}}/{file.path}", template=True)()
            return file.path, stored["content"]
    return None


def preview_parameters(config, target, connections):
    for port in ("template", "schema"):
        if getattr(target, "parameter_" + port) and connections["inputs"].get(port):
            raise Error("invalid_edge", f"{port} is fixed by the backend")
    inputs = connections["inputs"].get("template", [])
    outputs = connections["outputs"].get("Output files", [])
    filename = target.parameter_file
    destination_label = "{rundir}/" + filename
    if outputs:
        destination = peer_location(outputs[0], "rundir")
        if destination:
            options, file = destination
            filename = file.path
            collection = options.get("workdir_collection")
            if collection:
                if not relative_path(collection) or file.location != "workdir":
                    raise Error("invalid_file", "A collection requires a workdir output and a relative directory")
                destination_label = f"{{workdir}}/{collection}/<run>/<stage>/{file.path}"
            else:
                destination_label = f"{{{file.location}}}/{file.path}"
        else:
            filename = None
            destination_label = "Resolved at execution"
    result = {"message": f"Parameter file destination: {destination_label}"}
    tree, prototype = {}, None
    if inputs:
        notice = "Template resolved at execution. Edit explicit overrides here."
        try:
            if source := connected_parameter_text(config, target, inputs[0]):
                tree, prototype = parse_template(*source)
                result.update(template_preview(tree, prototype, has_template=True))
                notice = ""
        except Error as error:
            notice = str(error)
        if notice:
            result["message"] += "\n" + notice
    else:
        tree, prototype = template_for(target, Machine(target))
        result.update(template_preview(tree, prototype, has_template=bool(target.parameter_template)))
    schemas = connections["inputs"].get("schema", [])
    if target.parameter_schema or schemas:
        check_schema_output(filename)
        if path := target.parameter_schema:
            source = path, Machine(target).get("/", path).decode("utf-8")
        else:
            source = connected_parameter_text(config, target, schemas[0])
        if source:
            try:
                result.update(schema_preview(parse_parameter_schema(*source), tree, prototype))
            except ValueError as error:
                raise Error("invalid_parameters", f"{source[0]}: {error}") from error
        else:
            result["message"] += "\nSchema resolved at execution."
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
        return preview_parameters(config, target, connections)
    if target and target.delegated:
        return delegated_references(target, connections)
    raise Error("unknown_file_target", "Select an installed target that offers a File preview")
