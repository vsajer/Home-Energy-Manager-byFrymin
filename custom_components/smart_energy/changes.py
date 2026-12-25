"""Describe what a settings save really changed, for the activity log."""


def changed(old, new, prefix=""):
    """Map every differing setting to its old and new value; the automation is opened up."""
    old, new = old or {}, new or {}
    result = {}
    for key in sorted({*old, *new}):
        before, after = old.get(key), new.get(key)
        if before == after:
            continue
        if key == "automation" and isinstance(before or {}, dict) and isinstance(after or {}, dict):
            result.update(changed(before, after))
        else:
            result[prefix + key] = [before, after]
    return result