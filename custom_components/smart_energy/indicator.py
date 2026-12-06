"""Power threshold and afterglow for one cockpit appliance indicator."""


class Indicator:
    def __init__(self):
        self.active = False
        self.ended_at = None
        self.deadline = None

    def update(self, now, watts, running, threshold, hold):
        if running is False:
            active = False
        elif threshold > 0:
            active = watts is not None and watts >= threshold
        else:
            active = running if watts is None else watts > 0
        if self.active and not active:
            self.ended_at = now
        if active:
            self.ended_at = None
        self.active = bool(active)
        expires = self.ended_at + hold if self.ended_at is not None else None
        self.deadline = expires if expires is not None and expires > now else None
        return {"active": self.active, "glow": self.active or self.deadline is not None}
