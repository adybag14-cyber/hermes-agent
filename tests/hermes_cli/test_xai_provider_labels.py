"""Regression tests for xAI provider label disambiguation."""

import pytest

from agent import models_dev
from hermes_cli.models import provider_label
from hermes_cli.providers import get_label


@pytest.mark.parametrize("name", [None, "xAI", "SpaceXSI"], ids=["offline", "original", "renamed"])
def test_xai_oauth_provider_label_is_not_collapsed_to_api_key_label(monkeypatch, name):
    """API-key and OAuth labels must agree in both pickers even as the feed changes."""
    catalogue = {} if name is None else {"xai": {"id": "xai", "name": name, "models": {}}}
    monkeypatch.setattr(models_dev, "fetch_models_dev", lambda **_: catalogue)
    provider = models_dev.get_provider_info("xai")
    assert (provider.name if provider else None) == name

    assert get_label("xai") == "xAI"
    assert get_label("xai-oauth") == "xAI Grok OAuth (SuperGrok / Premium+)"
    assert get_label("grok-oauth") == "xAI Grok OAuth (SuperGrok / Premium+)"
    for key in ("xai", "xai-oauth", "grok-oauth"):
        assert provider_label(key) == get_label(key)
