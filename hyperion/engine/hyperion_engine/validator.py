"""Tool call validator, concise retry feedback, reversible file snapshots, and irreversible confirm gate."""

from __future__ import annotations

import json
import re
import shutil
import time
from pathlib import Path
from typing import Any

UNDO_DIR = Path(".hyperion_undo")

_FENCE_RE = re.compile(r"```(?:json)?\s*([\s\S]*?)```", re.IGNORECASE)


def _extract_json_text(raw_output: str) -> tuple[str, bool]:
    text = raw_output.strip()
    match = _FENCE_RE.search(text)
    if match:
        return match.group(1).strip(), True
    return text, False


def _matches_type(value: Any, expected: str) -> bool:
    if expected == "string":
        return isinstance(value, str)
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "array":
        return isinstance(value, list)
    if expected == "object":
        return isinstance(value, dict)
    return True


def _build_retry_prompt(issues: list[dict[str, str]], active_tools: list[dict[str, Any]]) -> str:
    allowed = ", ".join(t["name"] for t in active_tools)
    lines = ["Your last tool call could not run. Fix these issues and return ONLY valid JSON:"]
    for issue in issues:
        lines.append(f"- {issue['message']}")
    lines.append(f'Allowed tools: [{allowed}]. Format: {{"tool":"<name>","args":{{...}}}}')
    return "\n".join(lines)


def validate_tool_call(raw_output: str, active_tools: list[dict[str, Any]]) -> dict[str, Any]:
    json_text, extracted_from_fence = _extract_json_text(raw_output)
    try:
        parsed = json.loads(json_text)
    except json.JSONDecodeError:
        issues = [{
            "code": "INVALID_JSON",
            "field": "",
            "message": 'Output was not valid JSON. Reply with only {"tool":"<name>","args":{...}}.',
        }]
        return {
            "valid": False,
            "extracted_from_fence": extracted_from_fence,
            "issues": issues,
            "retry_prompt": _build_retry_prompt(issues, active_tools),
        }

    if not isinstance(parsed, dict):
        issues = [{
            "code": "NOT_AN_OBJECT",
            "field": "",
            "message": 'Top-level JSON must be an object with "tool" and "args" keys.',
        }]
        return {
            "valid": False,
            "extracted_from_fence": extracted_from_fence,
            "issues": issues,
            "retry_prompt": _build_retry_prompt(issues, active_tools),
        }

    tool_name = parsed.get("tool")
    args = parsed.get("args")
    tool_map = {t["name"]: t for t in active_tools}

    if not isinstance(tool_name, str) or tool_name not in tool_map:
        issues = [{
            "code": "UNKNOWN_TOOL",
            "field": "tool",
            "message": f'Tool "{tool_name}" is not in the active set.',
        }]
        return {
            "valid": False,
            "extracted_from_fence": extracted_from_fence,
            "issues": issues,
            "retry_prompt": _build_retry_prompt(issues, active_tools),
        }

    if not isinstance(args, dict):
        issues = [{
            "code": "INVALID_ARGS",
            "field": "args",
            "message": '"args" must be a JSON object matching the required parameters.',
        }]
        return {
            "valid": False,
            "extracted_from_fence": extracted_from_fence,
            "issues": issues,
            "retry_prompt": _build_retry_prompt(issues, active_tools),
        }

    tool_def = tool_map[tool_name]
    params = tool_def.get("parameters", {})
    props = params.get("properties", {})
    required = params.get("required", [])
    issues: list[dict[str, str]] = []

    for req_field in required:
        if req_field not in args or args[req_field] is None:
            expected_type = props.get(req_field, {}).get("type", "value")
            issues.append({
                "code": "MISSING_REQUIRED_FIELD",
                "field": req_field,
                "message": f'Missing required field "{req_field}" ({expected_type}).',
            })

    for field, val in args.items():
        if field not in props:
            continue
        expected_type = str(props[field].get("type", ""))
        if expected_type and not _matches_type(val, expected_type):
            issues.append({
                "code": "TYPE_MISMATCH",
                "field": field,
                "message": f'Field "{field}" must be {expected_type}, got {type(val).__name__}.',
            })
        enum_vals = props[field].get("enum")
        if enum_vals and val not in enum_vals:
            issues.append({
                "code": "INVALID_ENUM",
                "field": field,
                "message": f'Field "{field}" must be one of {enum_vals}.',
            })

    if issues:
        return {
            "valid": False,
            "extracted_from_fence": extracted_from_fence,
            "issues": issues,
            "retry_prompt": _build_retry_prompt(issues, active_tools),
        }

    safety_class = tool_def.get("safetyClass", "reversible")
    mode = "irreversible_gate" if safety_class == "irreversible" else "reversible_snapshot"

    return {
        "valid": True,
        "extracted_from_fence": extracted_from_fence,
        "tool": tool_name,
        "args": args,
        "safety_class": safety_class,
        "mode": mode,
        "issues": [],
        "retry_prompt": None,
    }


def snapshot_file(target_path: str | Path, undo_dir: Path = UNDO_DIR) -> dict[str, Any]:
    """Save a real local backup before a reversible file write/patch."""
    target = Path(target_path)
    undo_dir.mkdir(parents=True, exist_ok=True)
    snap_id = f"snap_{int(time.time() * 1000)}"
    existed = target.exists()
    backup_file: str | None = None

    if existed and target.is_file():
        dst = undo_dir / f"{snap_id}__{target.name}"
        shutil.copy2(target, dst)
        backup_file = str(dst)

    meta = {
        "snapshot_id": snap_id,
        "target_path": str(target),
        "existed_before": existed,
        "backup_file": backup_file,
        "created_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    meta_path = undo_dir / f"{snap_id}.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    return meta


def rollback_snapshot(snapshot_id: str, undo_dir: Path = UNDO_DIR) -> dict[str, Any]:
    """Restore a local file from a previously recorded snapshot."""
    meta_path = undo_dir / f"{snapshot_id}.json"
    if not meta_path.exists():
        raise FileNotFoundError(f"Snapshot not found: {snapshot_id}")

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    target = Path(meta["target_path"])

    if meta["existed_before"] and meta["backup_file"]:
        backup = Path(meta["backup_file"])
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(backup, target)
        action = "restored"
    elif not meta["existed_before"] and target.exists():
        target.unlink()
        action = "deleted_new_file"
    else:
        action = "noop"

    return {
        "snapshot_id": snapshot_id,
        "target_path": str(target),
        "action": action,
    }
