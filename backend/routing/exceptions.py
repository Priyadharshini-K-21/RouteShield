class InvalidLocationError(Exception):
    """Raised when an address cannot be resolved or coordinates are out of range."""


class RoutingProviderError(Exception):
    """Raised when an external geocoding or routing provider fails."""
