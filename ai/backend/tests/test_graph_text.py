import pytest

from cyberos_ai.services.graph_text import display_name, relation_line


@pytest.mark.parametrize(
    ("label", "name", "expected"),
    [
        ("API_Endpoint", "post_api_v1_notifications_email", "API POST /api/v1/notifications/email"),
        ("API_Endpoint", "patch_api_v1_users_me", "API PATCH /api/v1/users/me"),
        ("Database_Table", "email_outbox", "bảng email_outbox"),
        ("Feature", "account_registration", "tính năng account registration"),
        ("Role", "admin", "vai trò admin"),
        ("Spec", "spc_3", "spec SPC-3"),
    ],
)
def test_nodes_read_as_people_name_them(label, name, expected):
    assert display_name(label, name) == expected


@pytest.mark.parametrize(
    ("relation", "outgoing", "expected"),
    [
        ("MODIFIES", True, "- ghi vào bảng email_outbox (MODIFIES)"),
        ("MODIFIES", False, "- bị ghi bởi bảng email_outbox (MODIFIES)"),
        ("CALLS", False, "- được gọi bởi bảng email_outbox (CALLS)"),
        ("DEPENDS_ON", True, "- phụ thuộc vào bảng email_outbox (DEPENDS_ON)"),
        ("DEFINES", False, "- được định nghĩa trong bảng email_outbox (DEFINES)"),
    ],
)
def test_relations_read_as_vietnamese_with_their_ontology_tag(relation, outgoing, expected):
    assert relation_line(relation, outgoing, "bảng email_outbox") == expected
