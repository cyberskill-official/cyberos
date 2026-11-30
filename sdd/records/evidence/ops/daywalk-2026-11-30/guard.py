#!/usr/bin/env python3
"""Session guard: the daywalk branch only (DEC-345), exact app tree; scratch, not product code."""
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from urllib.parse import quote, unquote, urlencode, urlsplit
import json
import os
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[5]
# the app/supabase and app/src trees of d47504bdd (SDD-TEAM-01 delivery, DEC-344); app/README.md's generated block may differ
EXPECTED_TREES = {'app/supabase': '0f22f836b54eb7aea7d4da227645ce18f0abc207', 'app/src': '90b8c7f1e2a235a5eca965b6adc77bbd69146be3'}
DAYWALK_REF = 'ybxksutdsfffcmvcksii'
HOST = 'aws-1-ap-southeast-1.pooler.supabase.com'
# every migration and its SHA-256, in order (two lists, so the secret scan reads no file name as a key)
NAMES = ['0001_schema_v0_people_and_drafts.sql', '0002_admission_and_membership.sql', '0003_objects_and_read_paths.sql', '0004_discovery.sql', '0005_context_allowance_inference.sql', '0006_packages_review_gate1.sql', '0007_exports_trace_lessons.sql', '0008_read_views.sql', '0009_source_coverage_generation.sql', '0010_connector.sql', '0011_api_role_grants.sql', '0012_function_execute_lockdown.sql', '0013_god_role_overrides.sql', '0014_gate_overrides.sql', '0015_resume_view.sql', '0016_deliveries_submissions.sql', '0017_assessments_findings.sql', '0018_gate2.sql', '0019_gate2_overrides.sql', '0020_capabilities_releases.sql', '0021_adapter_projections.sql', '0022_adapter_toggles_probe.sql', '0023_adapter_pins_migrations.sql', '0024_handoffs.sql', '0025_privilege_lockdown.sql', '0026_gate2_evidence_conditions.sql', '0027_assessments_by_evidence_reviewer.sql', '0028_connector_hardening.sql', '0029_route_assurance.sql', '0030_connector_availability.sql', '0031_attestation_max_age.sql', '0032_coverage_version_order.sql', '0033_proposal_shape.sql', '0034_proposal_shape_qa.sql', '0035_member_source_manual.sql', '0036_replay_scope.sql', '0037_gate_membership_first.sql', '0038_gate1_attribution_not_overridable.sql', '0039_gate1_chain_immutable.sql', '0040_membership_one_current.sql', '0041_remove_member_project_lock.sql', '0042_gate_lock_order.sql', '0043_apply_proposal_row_lock.sql', '0044_inference_request_conversation_lock.sql', '0045_evidence_reviewer_both_ways.sql', '0046_org_reads_need_admission.sql', '0047_member_check_self_only.sql', '0048_pairing_attempt_limit.sql', '0049_latest_row_order.sql', '0050_trace_deliveries.sql', '0051_attachment_stage_bind.sql', '0052_bind_record_fields.sql', '0053_gate2_attachment_recheck.sql', '0054_admin_views.sql', '0055_attachment_integration.sql', '0056_history_immutable.sql', '0057_revision_out_of_date.sql', '0058_reservation_settlement.sql', '0059_export_log_pointer.sql', '0060_maintenance_flag.sql', '0061_maintenance_disclosure.sql', '0062_storage_no_client_read.sql', '0063_settlement_bounded.sql', '0064_immutable_no_truncate.sql', '0065_pairing_lock_per_prefix.sql', '0066_member_change_lock_order.sql', '0067_member_check_before_lock.sql', '0068_maintenance_reads_and_switch.sql', '0069_attachment_no_html.sql', '0070_latest_row_order_rest.sql', '0071_settle_at_estimate.sql', '0072_pairing_no_global_lock.sql', '0073_attestations_no_truncate.sql', '0074_attestations_history_guard.sql', '0075_acceptance_scope.sql', '0076_scope_never_overridden.sql', '0077_scope_runs_declared.sql', '0078_trace_counts_gate_runs.sql', '0079_delivery_names_runs.sql', '0080_submission_runs_no_truncate.sql', '0081_scope_binding_lows.sql', '0082_acknowledge_runs_owner_versions.sql', '0083_findings_converge.sql', '0084_complete_queues.sql', '0085_discovery_history.sql', '0086_nonmember_not_found.sql', '0087_export_archive_nonmember.sql', '0088_connector_renew_held_first.sql', '0089_object_mirror.sql', '0090_decision_journal.sql', '0091_logical_export.sql', '0092_export_runs.sql', '0093_recovery_import.sql', '0094_first_owner.sql', '0095_profile_enablement.sql', '0096_profile_enable_guard.sql', '0097_journey_lows.sql', '0098_bootstrap_loader.sql', '0099_bootstrap_loader_review.sql', '0100_profile_catalog_default.sql', '0101_unit_path_loader_lows.sql', '0102_state_audit_highs.sql', '0103_generated_scope_approver.sql', '0104_contract_approver.sql', '0105_pause_reaches_requests.sql', '0106_discard_proposal.sql', '0107_proof_on_delivery_page.sql', '0108_attestation_listing.sql', '0109_state_audit_mediums.sql', '0110_owner_handover.sql', '0111_owner_recovery.sql', '0112_home_queue_values.sql', '0113_provider_keys.sql', '0114_cloud_profiles.sql', '0115_member_keys_permission.sql', '0116_admission_end.sql', '0117_key_source.sql', '0118_export_excludes_keys.sql', '0119_keys_review_fixes.sql', '0120_shell_handover.sql', '0121_cloud_profile_estimate.sql', '0122_team_case.sql', '0123_independent_review.sql', '0124_team_removal.sql', '0125_team_gate1_label.sql', '0126_team_gate2.sql', '0127_team_label_shown.sql', '0128_review_bundle.sql', '0129_team_statement.sql', '0130_team_state_audit.sql', '0131_team_full_proof_selection.sql', '0132_team_review_r1.sql', '0133_team_review_r2.sql', '0134_cloud_spend_if_charged.sql', '0135_admission_grant_locks.sql', '0136_first_day_read_model.sql', '0137_notices.sql', '0138_cloud_not_sent_released.sql', '0139_team_plain_owner.sql', '0140_team_owner_words.sql', '0141_team_proof_offered.sql', '0142_team_proof_offered_case.sql']
PINS = ['92d2114000f3f245201cce5c9e301d2ef1070b023c5beec8cdd1319d3a57f244', 'cf811c69922ee6cc6c7c23fb8e4699f5ade1cf1d142459fde2da4a51b88ff465', '842cf251e4a1edf8929351e02d4224c5b2e2d09fb7e1325fd7f8565d391315e4', '568c739d15bd16ddc7d228f86d5de5a214045fedb9d842394a76e1eabb4df7d2', '0a74773e83ca584fc20d0683763988dcfabf2b4e13aa2e08756787d12c18d2aa', '6f21b6bddfc520309deb15436b259f7f777a4b389ac48a294376520983cb9e16', 'b738679037bf505fe895708c59a3866eeec5f0315019216d9f139cada9d98e90', '7c6ad79faaf54e32b3538394faa6ac0f3882b8a2cf9301d9bad38d0333bb4c97', '895c5b32384f99be8229179d12f67ac9d063b320c8c4cc9e43a6dabae64d0c35', '0484a6d20f47ce10fdb060eb9c1f572a6174bea7fefb5167808775a08581f113', '77b866661d4caa24deec949fdb7088d8de61831327cdd29a09e093106d2c39c0', 'b38f1b344e614df02a1816242d56ec0223410c64f8ce6f482b5b1fc0e31d80f0', '53be5a0b61c292fdce29e0918a94807b03d52ca027e346dd02a7ba4af67a336c', '234ccd1d8bede4e72e50753b4ae6f5cf608c93bd8878695665ca221daf94fa62', '2ee8fa854222c3d32b33a8a92ec8f76f6047f1c74147b4fdb200f16509369329', 'e2c56ab0ff14edbba1f6905eaf5cd1630eb1a15135bc4d64b3c0cfbe035b9dbc', 'b17d81efe7e796bce1658e048aa115c47bb278c20be93dc06d4aa73cc2de3de7', 'e44a69c12bce8ca25795bba235dca6dabc3c62d3a37675f00254fcb27352c249', 'b040b1d3de7392fde80717b33c052a558bf339ce8e64ea6c2c0611fab1aa72d7', '5e3cde9e08585519766476e6c960d4c52d186832eacd4781c998c7fbf2de0313', '5c75b48e5d88fb2e9a3f4b8593e9aedec2b7cdfa79225f1de86b83b64bd839a2', 'af62e247cc7f9e7efc6bba38b65ea90ff2527f8d370f2123eb698b300a6894ec', '879be6e0af4cd8bd997b384fe51aa53f4fa7591f6c065bcbd6ec22df2e469692', 'd4c8f097e768324325f2792a8759c5d093cbf158cf8feb248d839cb339ea125b', '9d172f1c80c6008439929ac840183b9762a3995e4d3224746b10df943a1e554b', 'd2066d6949030e45ea0c6c4412b53009df03d2850fd13a05310d86ed7ab880d6', '15e73aad34a3c15f2ad74cecec4d16ee2fafc4355aae1655b04c7ca3fb7da3a4', '6f9d5cb78c9e1cf67fee8b778412634263fbfcd53fac05f0da714bbbd418d207', '7a0b936f197d1b407f2e1883e71f8df5a49c401757389ac4374ac30f26bfab25', '92664387bd1f8be57e8845e72bbb91fe4b1af881057d725f8527fc9e7979e9ae', '8f69a7fe48ed0b5f2a328eb09127de9602b584310d5ba579c12340d70dc34499', 'b62d118257cf988d1da5940b89d08133c2a27922d4f9f224b5ef44f2fc7691a5', '0fa91e17e8c7a77bc6c7f4f4386566d0afd0ed8abf3057b1877f09622e97ec91', 'c8ae3010e719e5259bba6fd3a8f454874fe505232bfba187c6cf8781314df3a7', '03eb2d1413b77fb4fab2523442479f7401398e91f9f57c395b91fb0bfb151c68', '4579ec7ee3632d14a08479d990a0d91f824b37ab3db4469cda61f49163465e85', '3c2210e5d9be1137fd49cb46d091a3b13f0b973b770ccf5c469863a162498633', '22868349ccb28fe9b10317887b312e3020d9741d8fd4ee3ce636671475d502b8', '199f5648de06466c36877263ea59cefff75afe7c569191964263f19b48ccf5ea', 'b5bb0936c613880d5feeaf3dd9cfeff3284f9944de503c21eb6efc54dcfd24ba', '1fafe795cda09786465c1316bff1071f77cfaf5a715b2610add658df2109f672', '7e85ba873780d867aa07261afd8ac30dbf9fba66a8373477b5d02ae9e5aac214', 'd979b4beab14aff0cffc04f03a527ed5472b9c0c08c423737117dc8feaf25140', '7f58087a58236f1f16d4a536626668cc66509e2def06680c72551bd141a0d302', '2e2c62d17956e7f635993547b9a54bad88a6f5b11ef17e7e455b1fc5b1de73a2', 'd998a0d9544069447f60b8da71a8e45029313dce660ff06bc56be51ba0d74842', '2287332b94aef057874a125a229f43eaac17ce4dba4e8c2d4d52a768ab7ea246', 'b46df8bfa277a1a8af7139610953d331263100dd6168b5667c524bb423ffacfe', '1d8a6d8c86709f5593a8cda3ab49273a29c03ccd76efd0931c5133795b76270c', '9cc1567d8a26d6e0c61dd3200177598f9b52b9427855a097172998766cdb7ff1', 'ce36cd8660f791be16afa7643dd2bf2ff2c36495b9e0f66c0c390502c6837b63', '878768c15a608688ff456d4061d488f793c7e7aaa5314d0f22a3975990157922', '29b789fe937566bed2061b43c7d8543436a329b0036d5e0e1a1ec4bcd3d3c247', '9e5eec0fb64737c64ff5b2c3e2402c014853856b4f460a3e50b32a96a40bc265', '5a7bbee57c60cd3bffca9649472893400e9b0f06d268dde6f524b7ee8caca8b4', '164e14257134a46dce6a3fe5f4832d4d7a41ab1a31474a0cfffccd7877805736', '4d7e2110c41656578f862d971fdda60c9b6637bb3fe985301416e07e772dcd13', '1369c1471c4205ccffc64cd1b70adc496db8235b0d94e1a57fc5e2e95955ba3c', '6c2c2a0959c4a0095679ea02e8c00ea3d91671e08eb3eb28482769247e3e3940', 'ecd51b81aa10d0550ef9035131807eb5c1bbe91492eadf61aa87eae40255716d', '9692f3fd4001f019fb82c9b1307b4a11adf51e7f86ee5f07434ebdb807b55c6b', '4265b9b2deb2bad59d324c6658e778eda92c0dcefe41b9df9a1a3f5d8fb60b25', 'ca2a18bd2c70f51c2934e7f3e9b32e695d6a28740d413f07792c419110addd0c', '5d60301c45a5353eec0dbc3fa5868fbf199580e3adfcf6577c9362cb82241d92', '6cf105653c4f5843dc07cda0fedc69b966a924f4bfa939dbc48aeede89e43ae7', 'f3847581b5db6693052272cf913ff02a2119c0eb1fac556efd8eb96bc4622280', '1c50ffa49ef1cb38bdc27728315a130d67952720028efca09c87ff7b93725282', 'c5cb611944e98e636d7f890598018c624e8cba42b7e31315c389eccd38864cbe', 'da6940645caab376d86182d5427e1e1fffe73c1465b5b94fea499c03ff6a2333', 'c5483a45cdb698d1e23a5448efabcf7aa9e07c3aca9277b60234469893497b98', '035b49680f48fc981b32f0721abd8fec7d8a3482d8e96d8aad11b4a99303d5e6', '1534dc08f7091511fdfa7149754d8af64ced4348f2b6deb96ecd8c598775beb5', 'bfc4658aeaaaf960624ef12ec2054b27cb6145e691976aea074a95ac562102e7', '87a2869932977a4e9e1ec23991600027054e0cb4ffc8c2b1f6ecc0498ec7d58f', '25c32a9f04ee6922155ad031aae78045c222484317fb9e4e9c56065d64e97f1c', '04706a32c53f22eb10a386ca8eb665002a182051ece9e1366e653971932bef86', 'ff47577062e059bf02b07b23cfea47b679f8109a75db0edf95f2cd18927c03b2', 'e575e89135b6df86ec65c132d41bb4a6c16ca305a4c511875fc49b80b9bb87c8', '4f842f3d55b23e2938c0c3c70b14ab570fff5a13626d5a8b2e4fba5938474441', '7e4ed045a7c2395783450612ad3895e3628725ee0e758106a56f4171a5649635', '5ecf4c5aedceb63148ab22e3b2f1ad1562f7c16956d283385840ecf749e658ad', '4ebc7777ba370ce13a9c4f451c86a42ee0a3f47f7b4e0b770abe0ab4ffbf7bfd', 'eacad3b7cfffb593b973ba93db6c36d6a8d98f45c02fe66d255616cf86f49358', '595e2ccd5b270ffbca46c0a8410d56d4165f60bc873aa9911237eafe4f841357', 'db1a8e35fac33fb133a4d24c1f73e9dad6b43dd3a0a5342903488c4a483439f9', '50f6801b42a4883a0d7f04e2719e7ca4973146bc517ed2b0b34f7b1375e89ea9', 'ef25aa23f1914fb7ec4f306770d8c245026ecfe290a390e00b59c7fe1de9a47f', '75378a0dade5a0ea87832e4a41b5ad1963a26071836598dd5e807178faa1cf71', '63c95d5612ca239358e4917b0b078b6b8f0e4f7ca9d8bc085345951007589f66', '6fbcf677b36637468f44f61187d7937efecbcd8e5ad08fdd4b6aeffd28b91c2b', '9e75ecc2f8e8132212a8e816ace104d35d774ce4c023f34974e547aec9066713', '47ecb88abcec730a1522e9f88ebfd844ccdaf8a6e2b2f66b82e9458b382c7af4', '7a0bf34ccd78777ac362c076cf6b52b4efae59bf1789b1e15db2f3d3929b911a', 'e4ebd2ce2c5afe419052624dee0ae68ebe866f053c2f6265088ffa0086f7de66', '818a2d4037662ceca8ea56ae21ba3696d08be7d8816bb934dafa6714ef1b484f', 'af46bc88c89cce67f3d62ea5f7bd5006b61c39f76abee50ad31abbec6d1a7e5d', '4fab3d4398c8096e1b9822df20dd6726e3372b2aa7cc094aad77de628aed5485', 'a0e9e601986dfb215035aa794d5c527d69ff5ed58338ffbd54be0e52414219f5', '8de4ed6a9cb8501327247d8aaf478b5c1acf6330cbf36b6fc5046c881ebb499b', '5545e1209e78d34d439fd124cce22cd5bc722eb4485475114eec484c53ddd60a', 'b43f36d0bc93379768b29ddc654401cb2e0de947210145c850052fb309afcb55', '99a4e96bdba4268414835de9aaac5efa0068604b3e5a1bab0698be4b44d2f366', '4f1cbfbded19211903550e28375dc769bc918555b803c64dcca649d5239df71d', 'd4e988697a194b4006338dce6d6e773ade4d1b1aba54fab0884cff284d0994a0', '2aaacb2373bd7258295dfba2a650f6cabb71a2da4f002ceccad70fef57d61ab1', '387cfafe06f7a4b4776a2027f7a0af23433349b7b25b0affcbef5da8958ade8d', '5cb11f6596dc09f6f566bb7a531c966540b1eb05b4cc8d18d681a778ded4a6a3', '48151b813967f97f6f8c347982f353631d6cfb717762ba62bb6ef88f4e88bef8', '7197707c72a2d847a6f001f58f6394dcf3a9d59dfa862da25eecf6c912df52a0', 'f41af1b559bf15b56ec04fb8b43497484e60941e7cb2efca9fe3a5fe9d47cfc2', '70c92620738d886fb354773aad67d3bdf3c54c4b4d1848b5b100a2fd87f13566', '60f5b9e7f78111e131960801cde8e994b938054fd824d4e5fd060fface3c6dc6', '87ebeda79c72093bb26f558e85e61a10965a84a9482d43bdcf49a9aea2c44ed7', '5b57d8079d58202659af5ca93800142c550056c21a9189b6247c7c21cf773624', 'bffb78f702ec0db9f6190ddb0c1a0ed7e2383f4881730e33e5065423e1b1e9a4', 'ac44b51b5969335c01354c059500ab9cc8b740dae23792b054e9c413e736695a', '7dcbf850950d354f9b4a532efc42546e64e94b24bea55d525446d4de16ad76b7', '897a72ad0153e5b85b67ebae38f1a51ea26d152c804734744408d9ce01ee0a03', 'c128f44a602065e93e89c85f10ddf07bf836007977e20a1c18f3246d38b3f8a7', '468fea9d42a77a4a34c2fe4642f8e8d7418bc8dcda2a140bcbdd99ab4234839a', '359c27a09a481aa77a056d3d76a437e07e9cb7832552827c700dc04ca46b7a27', '8a231640d6f33dc08f5e62e433246958389d68f119f416ca9341d5282b1f1f70', '38af26c414fc7c0077f8b2411a912daad976e6bacf4a157c41bcdd3b8d556cb7', '0f273644235a0a55bf3dfffa2fcb453b6e99f11cf0b8028ad5151bfba8a2aa12', 'd7646cf917b65b607a12d23c383e9b60d36466abde36fcf7dcd44d4ecf49c9d6', '86fbd1af375bd2e147f33619fcaffcecd1b23d71c3afd22edd96bbfa9ecb9387', '613150acf000eba466dcba7cf9d4e51eb4612cc49d09c09ba39dabe5223984fc', '06aff3aa9d4352c6fefd47d6259c28023be9182e83d611e26d0c521794c39136', '54e06b4f01d0cfa02c916f4ca13c9a1b00dcb966738775f8faa677043a2ecad0', '879655c4a436639dc5aba17137e4ccc07d47a5174e5eec8a052de42ace397f6d', '1da8f96793b0756fec9b52761be7149f2425b7c86027cd662518158009418867', '28f4dcbc728e44b8c0e877e0cd4fbc715b35b324086f0fa4603b4019d8064bc8', 'b6f0d8e5f1d818998a0e7b6a14c17f8621c106658d0a743ece2bc00c8ba1d148', '598fec94d411518c22bdf35a46c524804df9c2d4a415cd9ae14a144979d90b81', '117341a014c6c0b7421f9fae39f2b53b34a96a8d6a4cd1396fb59abd996a110d', '481de993d2b135cff45f17058ed818f2c46f0250d5e0048cbd5151beab801a0f', 'a25e706028b699902a50f225fb69561d1fb951e583a8279850b84c3cff8a2910', 'cc57f08b1b7b4bcb7c2aad8e94d70a27d57bab24170d9091a033cf36252bd5cc', 'b0622c1437ffffb3766c36b2a7da7732a63df888cf605b372c4d1370f16057ba', 'bd2a39c89e3b4a602137dcfc704da57a2556ea1df7b32c7e77cfa79e3483da9e', '37e618fd59967c43f7dfa95d699d91a3d08a022dc90b8aa50659a3e965e3b3d8', 'f2f39da4960aab3550b9356571b5372a5afa420cb299724e7767291a69cfc543']
FILES = dict(zip(NAMES, PINS))
ENV_FILE = ROOT / 'app/.env.local'
KEY = 'DAYWALK_DATABASE_URL'
CA_SHA = '700723581420dd1ac98fd7e9ac529f0ef210eadcaf87fc868a3ad7d114c2f3b7'
CONFIG_SHA = '5812a40a9e5bcc025a51eca101ad8a6ccd025d28aeb6cb6b55dc6357d14702ca'
MODES = {'validate', 'list', 'dry-run', 'push', 'readonly'}


class Refusal(Exception):
    pass


def require(ok, reason):
    if not ok:
        raise Refusal(reason)


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], text=True,
                                   env={**os.environ, 'GIT_OPTIONAL_LOCKS': '0'}).strip()


def digest(path):
    return sha256(path.read_bytes()).hexdigest()


def validate(root=ROOT, ambient=None):
    ambient = os.environ if ambient is None else ambient
    forbidden = {'DATABASE_URL', 'PRODUCTION_DATABASE_URL', 'STAGING_DATABASE_URL', KEY,
                 'SUPABASE_DB_URL', 'SUPABASE_CA_FILE', 'NODE_TLS_REJECT_UNAUTHORIZED'}
    require(not (forbidden & ambient.keys()) and not any(k.startswith('PG') for k in ambient),
            'ambient database/TLS variables must be unset')
    for path, tree in EXPECTED_TREES.items():
        require(git(root, 'rev-parse', 'HEAD:' + path) == tree, path + ' tree changed')
    require(not git(root, 'status', '--porcelain', '--untracked-files=all', '--', 'app/supabase', 'app/src', 'app/package.json', 'app/package-lock.json'),
            'app has uncommitted or untracked files')
    app = root / 'app'
    migrations = app / 'supabase/migrations'
    local = sorted(p.name for p in migrations.glob('*.sql'))
    require(local == NAMES, 'local migrations are not exactly the pinned 0001 to 0142')
    for name, expected in FILES.items():
        require(digest(migrations / name) == expected, 'migration hash changed: ' + name)
    ca = app / 'supabase/prod-ca-2021.crt'
    require(digest(ca) == CA_SHA, 'CA hash changed')
    require(digest(app / 'supabase/config.toml') == CONFIG_SHA, 'config hash changed')
    # Select only this key; never source the env file or parse another URL's value.
    entries = []
    with ENV_FILE.open() as f:
        for line in f:
            key, sep, _ = line.partition('=')
            if sep and key.strip() == KEY:
                value = line.split('=', 1)[1].strip()
                if len(value) > 1 and value[0] in ('"', "'") and value[-1] == value[0]:
                    value = value[1:-1]
                entries.append(value)
    require(len(entries) == 1, 'expected exactly one ' + KEY + ' line')
    raw = entries[0]
    try:
        u = urlsplit(raw)
        valid = (u.scheme in ('postgres', 'postgresql') and
                 unquote(u.username or '') == 'postgres.' + DAYWALK_REF and
                 u.hostname == HOST and u.port == 5432 and u.path == '/postgres' and
                 '?' not in raw and '#' not in raw and bool(u.password) and
                 not any(c.isspace() for c in raw))
    except ValueError:
        valid = False
    require(valid, 'daywalk URL is not the exact allowed session pooler')
    password = unquote(u.password)
    require(not any(c in password for c in '\r\n\x00'), 'invalid password encoding')
    env = {k: ambient[k] for k in ('PATH', 'HOME', 'TMPDIR', 'LANG', 'LC_ALL') if k in ambient}
    env.update(PGPASSWORD=password, PGSSLMODE='verify-full', PGSSLROOTCERT=str(ca))
    cli_url = ('postgresql://' + quote('postgres.' + DAYWALK_REF, safe='') + '@' + HOST +
               ':5432/postgres?' + urlencode({'sslmode': 'verify-full', 'sslrootcert': str(ca)}))
    return {'root': root, 'app': app, 'ca': ca, 'env': env, 'url': raw,
            'password': password, 'cli_url': cli_url}


def run(ctx, args, *, env=None):
    process = subprocess.Popen(args, cwd=ctx['app'], env=env or ctx['env'],
                               text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    lines = []
    for line in process.stdout:
        for secret in (ctx['password'], quote(ctx['password'], safe=''), ctx['url']):
            line = line.replace(secret, '[REDACTED]')
        lines.append(line)
        print(line, end='', flush=True)
    code = process.wait()
    require(code == 0, 'child command failed with exit ' + str(code))
    return ''.join(lines)


def cli(ctx, *args):
    # the installed Supabase CLI, exactly 2.119.0 (no package fetch on this machine)
    version = subprocess.check_output(['supabase', '--version'], text=True, env=ctx['env'], stderr=subprocess.DEVNULL).strip()
    require(version == '2.119.0', 'supabase CLI is not 2.119.0: ' + version)
    return run(ctx, ['supabase', *args, '--db-url', ctx['cli_url']])


def remote_rows(ctx):
    out = cli(ctx, 'migration', 'list')
    cells = [[x.strip(' `') for x in line.split('|')] for line in out.splitlines() if line.count('|') == 2]
    return [(a, b) for a, b, _ in cells if a.isdigit() or b.isdigit()]


def pending_from(ctx):
    rows = remote_rows(ctx)
    applied = [b for _, b in rows if b]
    n = len(applied)
    require(applied == [f'{i:04d}' for i in range(1, n + 1)], 'remote is not a gap-free prefix 0001..n')
    want = [(f'{i:04d}', f'{i:04d}' if i <= n else '') for i in range(1, 143)]
    require(rows == want, 'local and remote differ beyond a pending tail')
    require(n < 142, 'nothing pending')
    print(f'AT {n:04d}: pending {n + 1:04d} to 0142', flush=True)
    return NAMES[n:]


def exact_dry_run(ctx, pending):
    out = cli(ctx, 'db', 'push', '--dry-run', '--skip-vault')
    names = re.findall(r'\b\d{4}_[A-Za-z0-9_]+\.sql\b', out)
    require(names == pending, 'dry run did not list exactly the pending pinned files')
    print(f'EXACT DRY RUN: {len(pending)} pinned files', flush=True)


def main():
    require(len(sys.argv) == 2 and sys.argv[1] in MODES, 'mode must be one of ' + ', '.join(sorted(MODES)))
    mode = sys.argv[1]
    ctx = validate()
    print('GUARD PASSED: trees ' + ', '.join(p + ' ' + t for p, t in EXPECTED_TREES.items()) + '; daywalk ' + DAYWALK_REF, flush=True)
    print('TLS verify-full; pinned CA ' + CA_SHA + '; config ' + CONFIG_SHA, flush=True)
    if mode == 'validate':
        for name, value in FILES.items():
            print(value + '  ' + name, flush=True)
        return
    env = {k: v for k, v in ctx['env'].items() if not k.startswith('PG')}
    env.update(DAYWALK_DATABASE_URL=ctx['url'], SUPABASE_CA_FILE=str(ctx['ca']))
    if mode == 'list':
        cli(ctx, 'migration', 'list')
    elif mode in ('dry-run', 'push'):
        pending = pending_from(ctx)
        exact_dry_run(ctx, pending)
        if mode == 'push':
            validate()  # check again immediately before mutation
            cli(ctx, 'db', 'push', '--yes', '--skip-vault')
    elif mode == 'readonly':
        run(ctx, ['node', 'scripts/readonly-checks.mjs', KEY], env=env)


if __name__ == '__main__':
    try:
        main()
    except Refusal as e:
        print('REFUSED: ' + str(e), file=sys.stderr)
        sys.exit(3)
