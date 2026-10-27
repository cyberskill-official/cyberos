"""Who may read what (PoC-B, #297): the principals of a request and the tag the semantic cache keys on."""

import pytest

from cyberos_ai.core.access import PUBLIC, Access, StaticIdentityStore, user_principal
from tests.conftest import make_settings


def test_cache_tag_ignores_order():
    assert Access.of(["b", "a", "public"]).cache_tag() == Access.of(["public", "a", "b"]).cache_tag()


def test_cache_tag_differs_by_principals():
    assert Access.of(["public"]).cache_tag() != Access.of(["public", "github_repo:mock/repo-b"]).cache_tag()


def test_everything_tag_is_all():
    assert Access.everything().cache_tag() == "all"
    assert Access.everything().unrestricted


def test_allows_needs_a_shared_principal():
    access = Access.of([PUBLIC, "github_repo:mock/repo-a"])
    assert access.allows(["github_repo:mock/repo-a"])
    assert not access.allows(["github_repo:mock/repo-b"])


def test_allows_empty_acl_is_false():
    assert not Access.of([PUBLIC]).allows([])


def test_everything_allows_any_acl():
    assert Access.everything().allows([])
    assert Access.everything().allows(["github_repo:mock/repo-b"])


def test_user_principal():
    assert user_principal("u1") == "user:u1"


async def test_static_identities_give_public_and_self():
    access = await StaticIdentityStore().resolve("u1")
    assert access.principals == frozenset({PUBLIC, "user:u1"})
    assert not access.unrestricted


@pytest.mark.parametrize(("raw", "expected"), [("a, b", {"a", "b"}), ("", set()), (" a ,, ", {"a"})])
def test_admin_user_ids_parsed(raw, expected):
    assert make_settings(admin_user_ids=raw).admin_user_id_set == frozenset(expected)
