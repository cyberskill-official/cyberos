---
id: "HR-M01"
title: "Module 01 - Quản lý Hồ sơ Nhân sự (URD V2)"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# M01 URD V2 — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-M01-URD-V2`
- Origin: Project owner supplied detailed URD; customer/official sign-off cần xác nhận
- Source filename: `M01_URD_V2.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `93d83965c010cac13fa5dbb301827714660a51fa50c571c7a74e83238c544a01`
- Top-level paragraphs: `742`
- Top-level tables: `44`
- Embedded media files: `4`
- Image references: `4`
- Customer-confirmation markers: `44`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v2/image1.png)
- [image2.png](assets-v2/image2.png)
- [image3.png](assets-v2/image3.png)
- [image4.png](assets-v2/image4.png)

## Document blocks

<!-- DOCX_P0002 -->
HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM)
<!-- DOCX_P0003 -->
TÀI LIỆU ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG
<!-- DOCX_P0004 -->
Module M01 — Nền tảng dùng chung & Phê duyệt
<!-- DOCX_P0005 -->
Sub-modules: M01.01 Workflow phê duyệt dùng chung · M01.02 Thông báo & Dịch vụ tài liệu
<!-- DOCX_TABLE_001 -->
| Dự án | Hệ thống Quản lý Nhân sự (HRM) |
| --- | --- |
| Module | M01 — Nền tảng dùng chung & Phê duyệt |
| Tài liệu | URD — Sub-modules M01.01 / M01.02 |
| Phiên bản | 1.0 (Draft) |
| Ngày | 2026-09-05 |
| Tác giả | BA |
| Trạng thái | Draft — các dòng ghi chú màu đỏ cần khách hàng xác nhận |
| Nguồn | HRM Requirements v4; phân tích team hr/docs/requirements/01-shared-platform/; bộ câu hỏi M01 |
<!-- DOCX_P0007 -->
Bảo mật — chỉ phục vụ review nội bộ
<!-- DOCX_P0010 -->
Mục lục
<!-- DOCX_P0011 -->
1. Giới thiệu 1
<!-- DOCX_P0012 -->
1.1. Mục đích 1
<!-- DOCX_P0013 -->
1.2. Quy ước tài liệu 3
<!-- DOCX_P0014 -->
1.3. Tài liệu tham chiếu 4
<!-- DOCX_P0015 -->
2. Actors & Khái niệm dùng chung 5
<!-- DOCX_P0016 -->
2.1. Actors dùng chung 5
<!-- DOCX_P0017 -->
2.2. Approved workflow 6
<!-- DOCX_P0018 -->
2.3. Tổ chức, làm đơn hộ & ủy quyền 7
<!-- DOCX_P0019 -->
3. M01.01 — Workflow phê duyệt dùng chung 11
<!-- DOCX_P0020 -->
3.1. Mục đích 11
<!-- DOCX_P0021 -->
3.2. Actors 12
<!-- DOCX_P0022 -->
3.3. Sơ đồ Workflow 12
<!-- DOCX_P0023 -->
3.4. Workflow duyệt 13
<!-- DOCX_P0024 -->
3.5. Use Cases 14
<!-- DOCX_P0025 -->
3.5.1. Khai báo và bật/tắt luồng duyệt 15
<!-- DOCX_P0026 -->
3.5.2. Nộp đơn, hệ thống tự tìm chuỗi duyệt 17
<!-- DOCX_P0027 -->
3.5.3. Phê duyệt / Từ chối 19
<!-- DOCX_P0028 -->
3.5.4. Rút và sửa lại đơn 21
<!-- DOCX_P0029 -->
3.5.5. Hủy và điều chỉnh sau duyệt 23
<!-- DOCX_P0030 -->
3.5.6. HR xác nhận cho Training/OT 25
<!-- DOCX_P0031 -->
3.5.7. Hộp thư duyệt và tiến trình 27
<!-- DOCX_P0032 -->
3.6. Business Rules 28
<!-- DOCX_P0033 -->
3.7. Ma trận Email thông báo 31
<!-- DOCX_P0034 -->
3.8. Báo cáo 32
<!-- DOCX_P0035 -->
3.9. Thiết lập (Settings) 33
<!-- DOCX_P0036 -->
3.10. Phụ thuộc 34
<!-- DOCX_P0037 -->
4. M01.02 — Thông báo & Dịch vụ tài liệu 34
<!-- DOCX_P0038 -->
4.1. Mục đích 34
<!-- DOCX_P0039 -->
4.2. Actors 35
<!-- DOCX_P0040 -->
4.3. Sơ đồ Workflow 36
<!-- DOCX_P0041 -->
4.4. Nguyên tắc outbox và event dùng chung 36
<!-- DOCX_P0042 -->
4.5. Use Cases 37
<!-- DOCX_P0043 -->
4.5.1. Cấu hình mẫu thông báo 38
<!-- DOCX_P0044 -->
4.5.2. Hệ thống tự gửi thông báo 40
<!-- DOCX_P0045 -->
4.5.3. Theo dõi gửi và gửi lại 42
<!-- DOCX_P0046 -->
4.5.4. Tệp đính kèm 44
<!-- DOCX_P0047 -->
4.5.5. Trạng thái gửi payslip và cảnh báo mẫu thiếu 46
<!-- DOCX_P0048 -->
4.6. Business Rules 48
<!-- DOCX_P0049 -->
4.7. Ma trận Email thông báo 50
<!-- DOCX_P0050 -->
4.8. Báo cáo 51
<!-- DOCX_P0051 -->
4.9. Thiết lập (Settings) 52
<!-- DOCX_P0052 -->
4.10. Phụ thuộc 53
<!-- DOCX_P0053 -->
5. M01.03 — Tích hợp nền tảng EAP 56
<!-- DOCX_P0054 -->
5.1. Mục đích 56
<!-- DOCX_P0055 -->
5.2. Actors 56
<!-- DOCX_P0056 -->
5.3. Sơ đồ Workflow 57
<!-- DOCX_P0057 -->
5.4. Nguyên tắc tích hợp 58
<!-- DOCX_P0058 -->
5.5. Use Cases 59
<!-- DOCX_P0059 -->
5.5.1. Đồng bộ OU 60
<!-- DOCX_P0060 -->
5.5.2. Đồng bộ user và SSO 62
<!-- DOCX_P0061 -->
5.5.3. Trash và soft-delete callback và restore 63
<!-- DOCX_P0062 -->
5.5.4. Clone quyền và thay thế user 65
<!-- DOCX_P0063 -->
5.5.5. Nhóm người dùng và phân quyền theo app và mass assignment 67
<!-- DOCX_P0064 -->
5.5.6. Đăng ký ủy quyền EAP 69
<!-- DOCX_P0065 -->
5.5.7. HRM tiêu thụ ủy quyền 70
<!-- DOCX_P0066 -->
5.5.8. Đăng ký ứng dụng và callbacks 72
<!-- DOCX_P0067 -->
5.5.9. Hàng đợi email trung tâm 74
<!-- DOCX_P0068 -->
5.5.10. In-app notification và file trung tâm 75
<!-- DOCX_P0069 -->
5.6. Business Rules 77
<!-- DOCX_P0070 -->
5.7. Ma trận Email thông báo 78
<!-- DOCX_P0071 -->
5.8. Báo cáo 79
<!-- DOCX_P0072 -->
5.9. Thiết lập (Settings) 79
<!-- DOCX_P0073 -->
5.10. Phụ thuộc 80
<!-- DOCX_P0075 -->
# Giới thiệu
<!-- DOCX_P0076 -->
## Mục đích
<!-- DOCX_P0077 -->
Tài liệu này định nghĩa yêu cầu người dùng cho toàn bộ module M01 — Nền tảng dùng chung & Phê duyệt, gồm 2 sub-module:
<!-- DOCX_P0078 -->
M01.01 — Workflow phê duyệt dùng chung: nền tảng workflow generic mà mọi đơn từ HRM đều dùng chung, thay vì mỗi form tự cài đặt chuỗi duyệt riêng. Sub-module này chuẩn hóa định nghĩa workflow, cách resolve người duyệt theo reporting line và cấp của người tạo, cách biên dịch route nhóm theo obligation graph, state machine và event dùng chung, các thao tác vòng đời gồm submit, approve, reject, recall, revise, cancellation, correction, cùng hai bước nhân sự đặc thù là HR Acknowledge cho Training và HR Confirm cho OT, cơ chế snapshot bất biến tại thời điểm submit, audit và signature evidence.
<!-- DOCX_P0079 -->
M01.02 — Thông báo & Dịch vụ tài liệu: các dịch vụ dùng chung gồm thông báo theo sự kiện, quản lý attachment, sinh PDF và Excel nền, chèn chữ ký cá nhân hiển thị, quản lý template theo form và sự kiện và ngôn ngữ và công ty, outbox và retry và delivery tracking, link an toàn tới form, version và lock hợp đồng final, tra cứu trạng thái gửi payslip.
<!-- DOCX_P0080 -->
Vai trò nền tảng của M01 là xương sống cho toàn bộ HRM:
<!-- DOCX_P0081 -->
Cho M02 (Tổ chức & Nhân sự): M01 tiêu thụ mô hình company và department và group và position cùng reporting line và effective membership từ hệ thống Identity mà M02 quản trị nghiệp vụ, đồng thời tiêu thụ ma trận account và role và permission cùng các role đặc thù như HR và HR Manager và Admin Manager và OIM và FIN và DFM và FM. M01 không sở hữu bảng OU và Position, chỉ snapshot lại tại thời điểm submit để resolve route.
<!-- DOCX_P0082 -->
Cho M03 (Tuyển dụng): các requisition và interview recommendation và offer và pre-employment tái sử dụng state machine và event và audit và attachment và export của M01, chỉ khác definition version được gán cho từng loại đơn.
<!-- DOCX_P0083 -->
Cho M04 (Chấm công, Đơn từ & Bảng công tháng): sáu workflow M04 gồm Leave và Individual OT và Individual Travel và Group Travel và Individual Training và Group Training đều chạy trên nền M01.01, dùng chung Primary branch, Group stage barrier, DLM và DGM All, HR Acknowledge và Confirm, Recall và Cancellation và Correction, ledger và outbox và export.
<!-- DOCX_P0084 -->
Cho M05 (Lương & Payroll): salary và payroll approval và FIN verification và payslip release dùng chung outbox và recipient resolver delivery tracking và PDF nền và audit của M01, trong đó payslip release là trường hợp bulk notification và document điển hình.
<!-- DOCX_P0085 -->
Ghi chú — cần khách hàng xác nhận: phạm vi dùng chung của M01 có bao gồm toàn bộ phê duyệt lương và FIN verification và payslip release của M05 ngay trong giai đoạn đầu hay chỉ cung cấp nền outbox và delivery tracking còn màn hình phê duyệt lương triển khai ở giai đoạn sau.
<!-- DOCX_P0086 -->
Nguyên tắc xuyên suốt là mọi form nghiệp vụ chỉ khai báo loại đơn trỏ tới một definition version đã publish, không tự định nghĩa chuỗi duyệt, không tự gửi email trong transaction nghiệp vụ, không tự render PDF từ dữ liệu hiện tại, không tự lưu audit theo cách riêng. Mọi khác biệt nghiệp vụ được biểu diễn bằng tham số evaluator được whitelist, completion policy AnyOne và All và Quorum, scope OU và role selector, và cấu hình template và limit và retention theo document class.
<!-- DOCX_P0087 -->
Mọi form mới chỉ cần chọn request type và activation đã live là có ngay route và event và notification và audit và export mà không code thêm.
<!-- DOCX_P0088 -->
Mọi thay đổi policy duyệt chỉ cần publish definition version mới và trỏ activation là submit mới dùng ngay mà request đang chạy không ảnh hưởng.
<!-- DOCX_P0089 -->
Mọi quyết định route đều giải thích được từ snapshot gồm ai ở OU nào role nào candidate nào policy nào.
<!-- DOCX_P0090 -->
Mọi email đều đi qua outbox và worker paged và dedupe nên không trùng không mất khi retry.
<!-- DOCX_P0091 -->
Mọi PDF và Excel đều render từ snapshot và template version nên số liệu khớp bản đã duyệt.
<!-- DOCX_P0092 -->
Mọi mutation đều audit ActualActor và represented participants và links và snapshot và timestamps.
<!-- DOCX_P0093 -->
Mọi khác biệt leave và OT và travel và training đều là tham số definition chứ không phải nhánh code riêng.
<!-- DOCX_P0094 -->
Mọi form M03 và M05 tái sử dụng cùng engine nên audit và timeline nhất quán toàn HRM.
<!-- DOCX_P0095 -->
Mọi snapshot đều có version hash để phát hiện recalc sai từ master hiện tại.
<!-- DOCX_P0096 -->
Mọi export đều có template version snapshot để đối chiếu khi khiếu nại số liệu.
<!-- DOCX_P0097 -->
Mọi link email đều hết hạn nhanh để giảm rủi ro forward và lộ dữ liệu.
<!-- DOCX_P0098 -->
Mọi attachment nhạy cảm đều có download audit để truy vết khi cần.
<!-- DOCX_P0099 -->
Mọi dead-letter đều có failure history để ops quyết định resend hay discard.
<!-- DOCX_P0100 -->
Mọi suppression missing template đều có ops alert để đóng gaps kịp thời.
<!-- DOCX_P0101 -->
## Quy ước tài liệu
<!-- DOCX_P0102 -->
Mỗi sub-module được cấu trúc: Purpose → Actors → Diagram → Approval → Use Cases (mỗi use case 1 mục riêng, kèm giải thích, mô tả, fields, workflow và ràng buộc) → Business Rules → Email → Reports → Settings → Dependencies.
<!-- DOCX_P0103 -->
Mỗi use case là một mục tự chứa: Giải thích (use case là gì, phục vụ ai, giá trị gì), Mô tả (actor, trigger, điều kiện trước, luồng chính, điều kiện sau, ngoại lệ), Fields (field của màn hình hoặc bản ghi thuộc use case đó, gồm kiểu dữ liệu và ràng buộc), Workflow (chuỗi duyệt riêng hoặc luồng hệ thống, hoặc dòng không cần duyệt với các UC xem và tra cứu và xuất), và Ràng buộc chính (các ràng buộc cốt lõi viết bằng lời văn).
<!-- DOCX_P0104 -->
Sơ đồ workflow của mỗi sub-module được đính kèm bằng ảnh PNG và giữ bản vector SVG để chỉnh sửa.
<!-- DOCX_P0105 -->
Các dòng ghi chú màu đỏ đánh dấu những điểm cần khách hàng xác nhận. Khi đã xác nhận, chỉ cần sửa đúng dòng ghi chú đó mà không phải viết lại toàn bộ use case.
<!-- DOCX_P0106 -->
Mọi bảng field trong tài liệu này dùng chung mẫu cột: STT, Field, Kiểu, Bắt buộc, Mô tả và ràng buộc. Cột Kiểu ghi rõ kiểu dữ liệu và miền giá trị. Cột Bắt buộc ghi Có hoặc Không hoặc Tự động hoặc Hiển thị hoặc Theo cấu hình.
<!-- DOCX_P0107 -->
Thuật ngữ tiếng Anh được giữ trong ngoặc đơn lần đầu xuất hiện để đối chiếu với tài liệu kỹ thuật, ví dụ Primary OU, obligation, coverage, stage barrier, snapshot, outbox, dedupe, lease, dead-letter.
<!-- DOCX_P0108 -->
Sơ đồ PNG đính kèm trong diagrams của từng sub-module và giữ bản SVG để chỉnh sửa mà không vẽ lại.
<!-- DOCX_P0109 -->
Bảng field dùng mẫu STT và Field và Kiểu và Bắt buộc và Mô tả, Kiểu ghi miền giá trị, Bắt buộc ghi Có và Không và Tự động và Hiển thị và Theo cấu hình.
<!-- DOCX_P0110 -->
Luồng chính của use case transaction luôn 5 tới 8 bước numbered để review dễ, use case tra cứu ghi rõ bộ lọc và grid.
<!-- DOCX_P0111 -->
Workflow của use case nền ghi rõ stage barrier và policy AnyOne và All và Quorum cùng self-coverage skip.
<!-- DOCX_P0112 -->
Ràng buộc viết bằng lời văn để khách hàng đọc hiểu mà không cần đọc code.
<!-- DOCX_P0113 -->
Ma trận email ghi To và CC per event, không dùng roster-wide CC.
<!-- DOCX_P0114 -->
Báo cáo ghi người xem và nội dung theo RLS, thiết lập ghi người thao tác và mô tả.
<!-- DOCX_P0115 -->
Mọi thay đổi sau xác nhận chỉ sửa đúng dòng ghi chú đỏ liên quan.
<!-- DOCX_P0116 -->
Số liệu ví dụ về cardinality như LM một người và DLM một tới nhiều là minh họa glossary, số thực tế theo Identity.
<!-- DOCX_P0117 -->
## Tài liệu tham chiếu
<!-- DOCX_TABLE_002 -->
| Tài liệu |
| --- |
| hr/docs/requirements/01-shared-platform/README.md — mục tiêu, sub-module, dependency, đầu việc cấp module |
| hr/docs/requirements/01-shared-platform/01-approval-workflows.md — glossary OU, actor model, definitions, individual route, group obligation graph, HR actions, state machine, transfer list, notification foundation, snapshot, exclusions |
| hr/docs/requirements/01-shared-platform/02-notifications-and-document-services.md — notification, attachment, PDF và Excel và print, đầu việc triển khai |
| Bộ câu hỏi khách hàng 01-shared-platform — approval workflows và notifications and document services, gồm các câu hỏi mở về audit retention, delegation, SLA và reminder và escalation, bulk approve, ad-hoc approver, template mapping, replay lịch sử, attachment limits, chữ ký số |
| Tài liệu thiết kế liên quan ở mức tham khảo — Approval Core ERD working design, không phải requirement |
| URD mẫu M04 — cấu trúc và văn phong được bắt chước cho tài liệu này |
| Quyết định chữ ký số và CA tại M07 — provider và contract dùng cho giai đoạn ký số thật |
<!-- DOCX_P0119 -->
# Actors & Khái niệm dùng chung
<!-- DOCX_P0120 -->
## Actors dùng chung
<!-- DOCX_TABLE_003 -->
| STT | Actor | Vai trò |
| --- | --- | --- |
| 1 | Nhân viên (Employee) | Người có yêu cầu nghiệp vụ, là RequestedFor của đơn cá nhân hoặc participant của đơn nhóm, tạo và submit và revise và recall đơn của mình, xem route snapshot và timeline và notification của mình |
| 2 | Supervisor / Group Leader | Head của Group khi Primary OU là Group, là cấp duyệt đầu trong nhánh Group, không phải role chèn thêm ngoài glossary chuẩn |
| 3 | Deputy Line Manager (DLM) | Deputy của Department thường, cardinality một tới nhiều người, policy All nghĩa là mọi holder effective đều phải duyệt trong route nhóm |
| 4 | Line Manager (LM) | Head của Department thường, cardinality một người, là cấp kết thúc của leave thường và là cấp bắt buộc trong mọi Full Level |
| 5 | Deputy General Manager (DGM) | Deputy tại root MAN, cardinality một tới nhiều người, policy All, tham gia cross-review khi requester là DGM hoặc GM |
| 6 | General Manager (GM) | Head duy nhất tại root MAN, tối đa một effective head, là final management approver của OT và Travel và Training |
| 7 | HR (Administrator / Manager) | Vận hành definition activation, cấu hình template và attachment limits và export template, theo dõi delivery và retry và dead-letter, thực hiện HR Acknowledge cho Training và HR Confirm cho OT khi là thành viên effective trực tiếp của OU ADM |
| 8 | Admin (Quản trị hệ thống) | Quản trị activation và disable và rollback definition version, quản trị template mapping và credentials mapping ngoài source, xem operations alert khi missing template, xem audit toàn hệ thống theo quyền |
| 9 | Hệ thống Identity | Nguồn sự thật về OU và effective membership và role và assignment versions, cung cấp API route và picker qua service token và scope, không cho trình duyệt gọi trực tiếp |
| 10 | Monthly Timesheet / Payroll (Bảng công tháng / Lương) | Hệ thống tiêu thụ downstream nhận append-only delta và reversal facts từ cancellation và correction qua ledger và outbox, không ghi trực tiếp vào bản ghi gốc đã snapshot |
| 11 | Người tạo thực tế (CreatedBy) và Người nộp (SubmittedBy) và Điều phối nhóm (Coordinator) | CreatedBy là actor tạo đơn, SubmittedBy là actor nộp version hiện tại, Coordinator là operator của đơn nhóm được phép edit và submit và revise và resubmit cùng CreatedBy, mọi mutation đều lưu ActualActor |
| 12 | Người duyệt thực tế (ActualActor) | Identity thực hiện approve và acknowledge và confirm và recall và cancellation và correction, luôn được lưu cùng represented participant và request và version và task và obligation links và snapshot và timestamp |
| 13 | EAP Admin | Quản trị OU và user và nhóm và ủy quyền và đăng ký ứng dụng và template email trên nền tảng tập trung. |
| 14 | HRM System | Ứng dụng đăng ký, tiêu thụ feed đồng bộ và callbacks và delegation info từ EAP, áp policy riêng theo module. |
| 15 | Registered Application | Các ứng dụng khác đăng ký trên EAP, cùng tiêu thụ identity và delegation. |
| 16 | Người được ủy quyên (Delegate) | User B hành động thay mặt user A trong hời gian ủy quyền còn hiệu lực. |
| 17 | External User | User không thuộc org chart nhưng thuộc nhóm truy cập ứng dụng cụ thê. |
| 18 | Hệ thống Identity nguồn (Local và Azure AD) | Nguồn đồng bộ user hàng ngày cho EAP. |
<!-- DOCX_P0121 -->
## Approved workflow
<!-- DOCX_TABLE_004 -->
| Họ | Chuỗi duyệt | Áp dụng cho |
| --- | --- | --- |
| To Line Manager | Originator bắt đầu ở cấp trên gần nhất trong Primary branch và kết thúc tại LM với leave thường, leave của cấp quản lý tiếp tục lên Management theo terminal rule riêng của module | Leave cá nhân |
| Full Level + HR Acknowledge / Confirm | Originator đi qua Supervisor nếu có và DLM nếu có và LM và DGM và GM, sau GM đi tiếp HR Acknowledge với Training hoặc HR Confirm với OT, Travel kết thúc ngay sau GM | Individual OT, Individual Travel, Group Travel, Individual Training, Group Training |
| Group stage barrier | Rào chắn theo stage toàn request: mở mọi Group Leader obligations trước, xong mới tới mọi DLM, rồi mọi LM, rồi mọi DGM, rồi GM, cuối cùng là HR action của module | Mọi đơn nhóm có từ hai participants trở lên |
| DLM / DGM All | Mọi effective holder tại cùng canonical level đều phải duyệt, cùng approver cùng level cùng version chỉ cần một bundled action | Mọi bước DLM và DGM trong cả đơn cá nhân và đơn nhóm |
| Self-coverage skip | Coverage của chính requester hoặc participant được bỏ qua và bắt đầu ở cấp cao hơn, cùng manager được duyệt subordinate coverage, creator và coordinator và submitter chỉ bị chặn self-coverage chứ không bị loại toàn cục khỏi candidate | Mọi route cá nhân và nhóm để chống tự duyệt |
<!-- DOCX_P0122 -->
Ghi chú — cần khách hàng xác nhận: trường hợp người tạo đơn đồng thời là GM thì có được tự duyệt hay không và ai là người duyệt thay, cơ chế ủy quyền duyệt khi Line Manager đi vắng có cho phép trong giai đoạn đầu hay hoãn toàn bộ delegation sang giai đoạn sau và trong thời gian hoãn thì xử lý đơn chờ duyệt của người vắng mặt như thế nào.
<!-- DOCX_P0123 -->
Quy tắc chung: reject ở bất kỳ Approval nào cũng reject toàn bộ version hiện tại, originator phải revise bằng cách clone thành draft version mới liên kết bản cũ và resolve lại toàn route khi resubmit. Approve và acknowledge comment là tùy chọn, reject reason là bắt buộc. Không có bước GM quay về LM trong sáu workflow hiện tại. HR obligations chỉ expose đúng Acknowledge hoặc Confirm, không có decision và edit action khác, không có reminder hay auto-complete.
<!-- DOCX_P0124 -->
## Tổ chức, làm đơn hộ & ủy quyền
<!-- DOCX_P0125 -->
Cấu trúc tổ chức chuẩn (ảnh hưởng chuỗi duyệt và phân bổ chi phí)
<!-- DOCX_P0126 -->
Root là MAN / Management với Head là GM tối đa một effective head và Deputy là DGM một tới nhiều người.
<!-- DOCX_P0127 -->
Department thường có Head là LM một người và Deputy là DLM một tới nhiều người. Thuật ngữ LM và DLM là effective organizational roles, không phải job title hard-code.
<!-- DOCX_P0128 -->
Group có cờ IsGroup bằng true, nằm dưới một Department, Head là Group Leader và Deputy là Deputy Group Leader một tới nhiều người. Deputy Group Leader là role riêng nhưng không nằm trong route seed của sáu definition M04.
<!-- DOCX_P0129 -->
Secretary là role riêng 0 tới nhiều người cho Department hoặc Group. Secretary không tự động là DLM hay Deputy Group Leader. OU vẫn active khi Head và Deputy và Secretary staffing chưa đủ, Identity hiển thị warning.
<!-- DOCX_P0130 -->
Các OU đặc thù gồm ADM cho hành chính nhân sự và FIN cho tài chính kế toán. HR Acknowledge và Confirm chỉ lấy candidate là mọi active direct effective member của OU Code ADM, loại trừ child OU, ADM không cần là Primary.
<!-- DOCX_P0131 -->
Cardinality chuẩn: LM một người, DLM một tới nhiều người, GM tối đa một người, DGM một tới nhiều người tại MAN, Secretary 0 tới nhiều người.
<!-- DOCX_P0132 -->
Primary OU và typed reference và effective-dated assignment
<!-- DOCX_P0133 -->
Mỗi request cá nhân có đúng một participant và resolve đúng một Primary OU effective tại Submit. Primary OU là Group thì nhánh là Group Leader tới DLM của Department cha tới LM tới DGM tới GM. Primary OU là Department thì nhánh là DLM tới LM tới DGM tới GM. Điểm bắt đầu là cấp trên gần nhất trên role của participant trong Primary branch.
<!-- DOCX_P0134 -->
Mỗi request nhóm có ít nhất hai unique participants và resolve đúng một Primary OU effective cho từng participant. Thiếu hoặc multiple hoặc inactive Primary của một participant cũng làm fail toàn route.
<!-- DOCX_P0135 -->
Mọi tham chiếu người và OU trong definition đều dùng typed reference trỏ tới OU scope và role selector, không bao giờ trỏ tới fixed person. Tham chiếu PER trực tiếp tới một cá nhân cố định không được phép trong definition seed.
<!-- DOCX_P0136 -->
Assignment và membership đều có hiệu lực theo thời gian. Submit snapshot lại user identity và Primary OU path và effective role và assignment và source versions và candidate IDs và compiled graph. HRM còn snapshot employment và company và work location và timezone và roster và calendar và policy và rate versions cùng participant-derived decision facts thực sự được dùng.
<!-- DOCX_P0137 -->
Thiếu hoặc inactive hoặc multiple Primary block Submit và routing. Thiếu Group Leader và DLM và DGM optional được ghi Skipped có reason. Thiếu mandatory LM và GM hoặc HR candidate làm RouteFailed trước khi mở actionable tasks.
<!-- DOCX_P0138 -->
Làm đơn hộ (on-behalf)
<!-- DOCX_P0139 -->
Làm hộ trong giai đoạn này chỉ áp dụng cho Training và Travel cá nhân và nhóm. Bất kỳ active Local và Directory employee nào cũng được tạo và submit hộ cho active employee khác mà không cần recipient confirmation. Leave và OT không làm hộ.
<!-- DOCX_P0140 -->
Không tạo đặc quyền riêng cho Secretary trong Training và Travel: mọi active employee có cùng quyền làm hộ, audit lưu đầy đủ CreatedBy và SubmittedBy và ActualActor.
<!-- DOCX_P0141 -->
Làm hộ không bao giờ cấp quyền tự duyệt. RequestedFor và participant không tự duyệt coverage của chính mình, coverage bắt đầu ở cấp trên.
<!-- DOCX_P0142 -->
Ghi chú — cần khách hàng xác nhận: có cần giới hạn làm hộ theo cùng OU hoặc theo assignment hoặc quyền làm hộ tường minh hay giữ nguyên cho phép bất kỳ nhân viên active nào làm hộ bất kỳ ai trong Training và Travel, và email khi làm hộ thì gửi cho người được làm hộ hay người làm hộ hay cả hai theo ma trận nào.
<!-- DOCX_P0143 -->
Ủy quyền và chuyển người duyệt (delegation & reassignment)
<!-- DOCX_P0144 -->
Ủy quyền chức năng và ủy quyền pháp lý, reminder, escalation, SLA và Admin reassignment đều Deferred trong M04.01 tới M04.06. Primitive task và audit hiện có được giữ dormant nhưng không expose API hay UI như feature hoàn chỉnh.
<!-- DOCX_P0145 -->
Giai đoạn tương lai phải định nghĩa delegated function và legal scope, validity, revocation, leaver handling, conflict rules trước khi expose các thao tác này.
<!-- DOCX_P0146 -->
Recall, cancellation và correction là versioned workflow operations trong giai đoạn này, không phải delegation.
<!-- DOCX_P0147 -->
Ghi chú — cần khách hàng xác nhận: phạm vi pháp lý của ủy quyền ký trong giai đoạn tương lai gồm những loại đơn nào và ai là người xác lập và thu hồi ủy quyền pháp lý và bằng chứng ký khi delegate approve gồm chữ ký của delegate kèm dòng thay mặt hay kèm văn bản ủy quyền hay cả chữ ký của cả hai bên.
<!-- DOCX_P0148 -->
Snapshot bất biến và dòng thời gian
<!-- DOCX_P0149 -->
Request và version lineage cùng route và action timeline là bất biến. Identity và source changes sau Submit chỉ ảnh hưởng version mới, không reroute version đang chạy.
<!-- DOCX_P0150 -->
Approval dùng Primary OU tại Submit. Activity ledger và report dùng Activity OU effective cho từng activity-date segment. Transfer không bao giờ rewrite hay reroute version hiện có.
<!-- DOCX_P0151 -->
Historical detail và report và PDF và ledger không bao giờ render hay recalculate từ current master data. Tên hiện tại chỉ được hiển thị như alias riêng nếu cần.
<!-- DOCX_P0152 -->
Correction chạy current route và emit append-only delta và reversal facts, không bao giờ mutate original snapshot.
<!-- DOCX_P0153 -->
Ví dụ minh họa Primary OU và self-coverage skip
<!-- DOCX_P0154 -->
Ví dụ một nhân viên thuộc Group khoan có Primary OU là Group đó: route là Group Leader của Group khoan tới DLM của Department chủ quản tới LM tới DGM tới GM. Nếu chính Group Leader là participant của đơn nhóm thì coverage Group Leader của người đó skip và bắt đầu từ DLM cha, nhưng Group Leader đó vẫn được duyệt coverage Group Leader của các participants khác là cấp dưới của mình trong cùng bundle.
<!-- DOCX_P0155 -->
Ví dụ một nhân viên văn phòng có Primary OU là Department FIN: route là DLM FIN tới LM FIN tới DGM tới GM. Nếu chính DLM FIN là originator thì coverage DLM FIN của mình skip và bắt đầu từ LM FIN, nhưng DLM đó vẫn duyệt được coverage DLM của nhân viên cấp dưới cùng Department trong đơn nhóm khác.
<!-- DOCX_P0156 -->
Ví dụ DGM là originator của đơn Travel cá nhân: route cần mọi peer DGM còn lại rồi tới GM. Nếu chỉ có một DGM duy nhất là chính originator thì coverage DGM skip hết và tới GM. Nếu GM là originator thì cần mọi DGM, không có DGM nào thì RouteFailed vì GM không tự duyệt.
<!-- DOCX_P0157 -->
Ví dụ đơn Group Training có ba participants thuộc hai Departments khác nhau: engine dựng ba Primary branch, gộp thành một obligation graph với stage barrier all Group Leader trước rồi all DLM rồi all LM rồi all DGM rồi GM rồi HR Acknowledge. Một LM quản lý hai trong ba participants chỉ cần một bundled action cho cả hai coverage cùng level.
<!-- DOCX_P0158 -->
Ví dụ minh họa transfer giữa workflow và activity ledger
<!-- DOCX_P0159 -->
Ví dụ nhân viên chuyển từ Department A sang Department B vào giữa tháng trong khi đơn Leave đã Approved trước ngày chuyển: approval route giữ Primary OU tại Submit là Department A, timeline không đổi, nhưng activity ledger của ngày nghỉ sau ngày chuyển dùng Activity OU là Department B cho từng activity-date segment để phân bổ chi phí đúng.
<!-- DOCX_P0160 -->
Ví dụ manager chuyển OU sau khi đã approve một stage: action đã ghi giữ snapshot OU cũ, stage kế tiếp của version đang chạy không reroute theo OU mới của manager, chỉ version mới sau transfer mới dùng OU mới.
<!-- DOCX_P0161 -->
Ví dụ policy OT đổi hệ số giữa lúc đơn đang InReview: version đang chạy giữ policy snapshot tại Submit, chỉ đơn nộp sau effective datetime của activation mới dùng hệ số mới, báo cáo lịch sử render từ snapshot cũ.
<!-- DOCX_P0162 -->
Quy tắc staffing thiếu và vacant
<!-- DOCX_P0163 -->
OU vẫn active khi Head và Deputy và Secretary staffing chưa đủ, Identity hiển thị warning cho HR và Admin để bổ sung.
<!-- DOCX_P0164 -->
Group Leader thiếu được Skipped có reason và route tiếp tục lên DLM cha. DLM thiếu được Skipped có reason. DGM thiếu được Skipped có reason trong route thường, nhưng DGM requester và GM requester áp cross-review riêng và có thể RouteFailed khi không còn peer.
<!-- DOCX_P0165 -->
LM thiếu là mandatory fail vì không có head department để chịu trách nhiệm. GM thiếu là mandatory fail vì không có final management. ADM candidate rỗng là mandatory fail vì không có HR để acknowledge và confirm.
<!-- DOCX_P0166 -->
Mọi skip đều ghi reason như vacant hay inactive hay no effective holder để timeline giải thích được vì sao bỏ qua cấp.
<!-- DOCX_P0167 -->
Ghi chú — cần khách hàng xác nhận: khi position đang vacant thì hệ thống bỏ qua cấp hay dùng acting hay delegate hay chuyển HR xử lý thủ công, và Identity hiển thị warning staffing thiếu cho những role nào và gửi cảnh báo cho ai theo chu kỳ nào.
<!-- DOCX_P0168 -->
Phân biệt Return for revision và Reject và Recall và Withdraw và Cancel
<!-- DOCX_P0169 -->
Reject kết thúc version hiện tại và bắt buộc reason, muốn nộp lại phải Revise clone version mới.
<!-- DOCX_P0170 -->
Recall rút version đang chạy trước final và tạo draft version mới, không cần approver đồng ý.
<!-- DOCX_P0171 -->
Cancellation là linked request sau final để hủy hiệu lực, Leave partial còn lại full, reject cancellation thì source vẫn effective.
<!-- DOCX_P0172 -->
Correction là linked request sau final để điều chỉnh delta mà không hủy toàn bộ, append-only và reference original snapshot.
<!-- DOCX_P0173 -->
HR không có nút Return riêng trong baseline, chỉ Acknowledge hoặc Confirm hoặc reject toàn version với OT Confirm khi sai nghiêm trọng.
<!-- DOCX_P0174 -->
Ghi chú — cần khách hàng xác nhận: thời gian lưu trữ audit và timeline và snapshot theo từng loại hồ sơ là bao lâu và có phân biệt hồ sơ nhân sự thường và hồ sơ lương và hợp đồng hay không, và sau bao lâu thì archive sang kho lạnh mà vẫn truy vết được khi thanh tra.
<!-- DOCX_P0175 -->
# M01.01 — Workflow phê duyệt dùng chung
<!-- DOCX_P0176 -->
## Mục đích
<!-- DOCX_P0177 -->
M01.01 cung cấp nền workflow generic để mọi đơn từ HRM từ leave và OT và travel và training nhóm và cá nhân cho tới requisition và offer và salary và payslip release đều chạy chung một engine, chung một state machine, chung một event catalog, chung một cách resolve người duyệt và biên dịch route nhóm. Thay vì mỗi module tự cài đặt chuỗi duyệt, M01.01 tách bạch ba lớp: definition bất biến do developer seed, activation trỏ definition version cho từng loại đơn, và route snapshot biên dịch tại submit cho từng request version cụ thể. Cách tách này giúp thay đổi rule chỉ ảnh hưởng request mới, request đang chạy giữ nguyên snapshot, lịch sử không bao giờ bị viết lại.
<!-- DOCX_P0178 -->
Quy tắc then chốt của M01.01 là route được quyết định hoàn toàn bằng Primary OU và role tại Submit cùng selectors trỏ tới OU scope và role, không bao giờ trỏ tới fixed person, steps chỉ dùng evaluator keys và parameters trong whitelist, không bao giờ chạy arbitrary scripts, completion policy luôn explicit là AnyOne hoặc All hoặc Quorum, và không task nào trở thành actionable cho tới khi toàn snapshot và graph biên dịch thành công. Mọi khác biệt giữa leave thường kết thúc tại LM, leave quản lý tiếp tục lên Management, OT kết thúc GM cộng HR Confirm, Training kết thúc GM cộng HR Acknowledge, Travel kết thúc sau GM, đơn nhóm mở theo stage barrier và DLM và DGM All, đều được biểu diễn bằng tham số definition chứ không phải code rẽ nhánh riêng lẻ.
<!-- DOCX_P0179 -->
Quy tắc then chốt: submit luôn trả 202 Accepted kèm RoutingOperationId và chạy Identity resolution theo bounded pages và checkpoints trong nền, approve và acknowledge comment là tùy chọn còn reject reason là bắt buộc, một reject ở bất kỳ Approval nào cũng reject toàn version, recall chỉ trước final management obligation, sau final chỉ dùng linked Cancellation hoặc Correction resolve theo organization và policies tại submit mới, correction luôn append-only delta và reversal facts.
<!-- DOCX_P0180 -->
## Actors
<!-- DOCX_P0181 -->
Nhân viên, các cấp duyệt (Supervisor, DLM, LM, DGM, GM), HR, Admin, Hệ thống Identity, Bảng công tháng và Phân hệ Lương — xem Mục 2.1.
<!-- DOCX_P0182 -->
## Sơ đồ Workflow
<!-- DOCX_P0183 -->
![Embedded DOCX image image1.png](assets-v2/image1.png)
<!-- DOCX_P0184 -->
Nền workflow phê duyệt dùng chung
<!-- DOCX_P0185 -->
Sơ đồ diễn tả vòng đời từ Draft tới PreparingRoute tới RouteFailed hoặc InReview tới Rejected hoặc PendingHrReview hoặc PendingHrConfirm hoặc Approved, cùng các nhánh Revise tạo draft version mới, Recall đóng active attempt thành Recalled và tạo draft version mới, Cancellation và Correction liên kết sau final, và worker notification expand recipient theo page và batch sau mỗi deterministic event.
<!-- DOCX_P0186 -->
## Workflow duyệt
<!-- DOCX_P0187 -->
Chuỗi duyệt theo cấp originator trong Primary branch:
<!-- DOCX_TABLE_005 -->
| Cấp originator | Chuỗi duyệt |
| --- | --- |
| Nhân viên có Primary OU là Group | Group Leader → DLM của Department cha → LM → DGM → GM → HR Acknowledge hoặc Confirm nếu loại đơn yêu cầu |
| Nhân viên có Primary OU là Department | DLM → LM → DGM → GM → HR Acknowledge hoặc Confirm nếu loại đơn yêu cầu |
| Group Leader | DLM của Department cha → LM → DGM → GM → HR bước nếu có |
| DLM | LM → DGM → GM → HR bước nếu có |
| LM | DGM → GM → HR bước nếu có |
| DGM requester | Mọi peer DGM rồi tới GM, không có peer thì tới GM |
| GM requester | Mọi DGM rồi kết thúc, không có DGM thì RouteFailed vì GM không tự duyệt |
<!-- DOCX_P0188 -->
Approve chuyển obligation kế tiếp trong cùng stage barrier hoặc sang stage cao hơn khi stage hiện tại đã satisfy. Reject với reason bắt buộc reject toàn version hiện tại bất kể policy AnyOne hay All hay Quorum.
<!-- DOCX_P0189 -->
Recall chỉ trước final management obligation, đóng active attempt thành Recalled và tạo draft version mới.
<!-- DOCX_P0190 -->
Revise sau Rejected tạo draft version mới liên kết version bị reject và resolve lại toàn route khi resubmit, không giữ approver snapshot cũ.
<!-- DOCX_P0191 -->
Cancellation sau final là linked request resolve theo organization và policies tại submit mới. Leave Cancellation hỗ trợ Morning và Afternoon và Full-day segments, OT và Travel và Training cancellation áp dụng full request. Cancellation bị reject thì approved source request vẫn effective. Cancellation được duyệt thì aggregate hiển thị Cancelled nhưng vẫn giữ original version là Approved.
<!-- DOCX_P0192 -->
Correction sau final chạy current route và emit append-only delta và reversal facts tham chiếu original snapshot và ledger, không mutate snapshot gốc. Locked period giữ PendingConsumerAcceptance, không xóa hay sửa record gốc.
<!-- DOCX_P0193 -->
State machine chuẩn: Draft → PreparingRoute → RouteFailed hoặc InReview → Rejected hoặc PendingHrReview hoặc PendingHrConfirm hoặc Approved. RetryRouting và ReturnToDraft là hai lối ra khỏi RouteFailed.
<!-- DOCX_P0194 -->
Group request-wide stage barrier mở mọi Group Leader obligations trước, rồi mọi DLM, rồi mọi LM, rồi mọi DGM, rồi GM, cuối cùng là HR action. DLM và DGM dùng All. Cùng approver cùng canonical level cùng request version act một lần cho mọi ready bundled obligations. Khác level phải action riêng.
<!-- DOCX_P0195 -->
Self-coverage skip và bắt đầu ở cấp cao hơn. Cùng manager được duyệt subordinate coverage. Creator và Coordinator và Submitter chỉ bị chặn self-coverage.
<!-- DOCX_P0196 -->
Thiếu Group Leader và DLM và DGM ghi Skipped có reason. Thiếu mandatory LM và GM hoặc HR candidate fail routing trước khi mở actionable tasks.
<!-- DOCX_P0197 -->
Group roster sau Submit bất biến, muốn đổi phải revise version mới và route lại toàn graph.
<!-- DOCX_P0198 -->
Definition version snapshot tại Submit, activation mới chỉ ảnh hưởng submit mới.
<!-- DOCX_P0199 -->
Mọi action ghi WorkflowActionObligation exact immutable để audit biết action nào hoàn thành obligations nào.
<!-- DOCX_P0200 -->
Comment approve và acknowledge tùy chọn, reject reason bắt buộc và hiển thị timeline.
<!-- DOCX_P0201 -->
HR step Training và OT là Review AnyOne ADM, không có edit hay reminder hay auto-complete.
<!-- DOCX_P0202 -->
Mọi transition ghi một deterministic event để worker expand và delivery idempotent.
<!-- DOCX_P0203 -->
## Use Cases
<!-- DOCX_P0204 -->
7 use case dưới đây gộp từ 17 use case bản full thành các bước quan sát được trên màn hình, các hành vi nội bộ engine được diễn giải bằng ngôn ngữ nghiệp vụ trong từng use case:
<!-- DOCX_TABLE_006 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Khai báo và bật/tắt luồng duyệt (3.5.1) | Màn hình quản trị workflow definition (Admin và HR vận hành) |
| Nộp đơn, hệ thống tự tìm chuỗi duyệt (3.5.2) | Form đơn nghiệp vụ của từng module (nút Submit) và tab Route và Timeline để xem kết quả |
| Phê duyệt và Từ chối (3.5.3) · Hộp thư và tiến trình (3.5.7) | Màn hình danh sách chờ duyệt dùng chung và tab Route và Timeline |
| Rút và sửa lại đơn (3.5.4) | Form chi tiết đơn (nút thay đổi theo trạng thái version) |
| Hủy và điều chỉnh sau duyệt (3.5.5) | Form cancellation và correction liên kết (chọn source approved request) |
| HR xác nhận cho Training/OT (3.5.6) | Màn hình chờ HR xử lý (chỉ expose đúng một action) |
<!-- DOCX_P0205 -->
→ 5 nhóm màn hình tổng cộng (Người dùng 1 · Approver 1 · HR chờ xử lý 1 · Admin definition 1 · Tra cứu và audit 1). Chi tiết engine (thử lại route, audit và signature evidence) xem Phụ lục A.
<!-- DOCX_P0206 -->
### Khai báo và bật/tắt luồng duyệt
<!-- DOCX_P0207 -->
Giải thích: Use case này phục vụ Admin và HR vận hành trong việc khai báo sẵn các luồng duyệt cho từng loại đơn (ví dụ đơn nghỉ phép đi qua những cấp nào) và quyết định luồng nào đang áp dụng, tạm dừng hay quay về bản cũ. Toàn bộ định nghĩa do developer khởi tạo sẵn theo chính sách đã chốt, không có màn hình tự vẽ luồng, nên mọi thay đổi chính sách đều được ghi phiên bản rõ ràng và không làm sai lệch đơn đang chạy.
<!-- DOCX_P0208 -->
Mô tả
<!-- DOCX_P0209 -->
Actor: Developer khởi tạo, HR Administrator và Admin vận hành
<!-- DOCX_P0210 -->
Trigger: Cần ban hành luồng duyệt mới khi chính sách đổi, hoặc tạm dừng nhận đơn mới, hoặc quay về bản cũ khi bản mới lỗi.
<!-- DOCX_P0211 -->
Điều kiện trước: Đã chốt cơ cấu tổ chức chuẩn và chính sách duyệt theo cấp. Không có hai bản cùng live cho một loại đơn.
<!-- DOCX_P0212 -->
Luồng chính:
<!-- DOCX_P0213 -->
Tạo bản nháp luồng duyệt gồm code, tên, các bước theo cấp, quy tắc duyệt chung (một người duyệt hay mọi người cùng duyệt) và quy tắc kết thúc.
<!-- DOCX_P0214 -->
Kiểm tra các bước chỉ dùng quy tắc cho phép, không trỏ đích danh một cá nhân cố định, rồi ban hành để khóa bản không cho sửa.
<!-- DOCX_P0215 -->
Chọn loại đơn và bản đang áp dụng, xem đối chiếu khác biệt giữa bản cũ và bản mới.
<!-- DOCX_P0216 -->
Xác nhận ngày giờ hiệu lực, từ thời điểm đó đơn mới dùng bản mới, đơn đang chạy giữ bản cũ.
<!-- DOCX_P0217 -->
Khi cần thì tắt nhận đơn mới của một loại (đơn đang chạy vẫn chạy bình thường) hoặc trỏ về bản cũ kèm lý do.
<!-- DOCX_P0218 -->
Điều kiện sau: Đơn mới đi theo bản đang live hoặc bị chặn rõ lý do nếu đã tắt. Lịch sử các bản được giữ để truy vết.
<!-- DOCX_P0219 -->
Ngoại lệ: Ban hành khi còn bước thiếu quy tắc thì bị chặn và liệt kê lỗi theo từng bước. Kích hoạt bản chưa ban hành thì bị chặn.
<!-- DOCX_P0220 -->
Ghi chú — cần khách hàng xác nhận: việc thay đổi workflow rule có cần một bước phê duyệt rule trước khi activation live hay không và ai là người duyệt rule, request đang chạy có giữ snapshot lúc submit hay tự chuyển sang rule mới, và disable một loại đơn có cần thông báo trước bao nhiêu ngày cho người dùng hay không.
<!-- DOCX_P0221 -->
Fields — Màn hình quản trị workflow definition và activation:
<!-- DOCX_TABLE_007 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Definition code | Chuỗi mã duy nhất | Có | Ví dụ LEAVE, IND_OT, IND_TRAVEL, GRP_TRAVEL, IND_TRAIN, GRP_TRAIN, không đổi sau ban hành |
| 2 | Definition name | Chuỗi 255 ký tự | Có | Tên hiển thị cho admin và báo cáo |
| 3 | Version | Số nguyên tăng đơn điệu | Tự động | Version 1, 2, 3, bất biến sau ban hành |
| 4 | Status | Enum | Tự động | Nháp, Đã ban hành, Đang áp dụng, Tạm dừng, Đã thay thế |
| 5 | Steps theo cấp | Danh sách có thứ tự | Có | Bước duyệt hoặc bước HR xác nhận, trỏ tới cấp tổ chức và quy tắc một người hay mọi người, không trỏ đích danh cá nhân |
| 6 | Terminal rule | Chuỗi cấu trúc | Có | Quy tắc kết thúc, ví dụ nghỉ phép thường dừng tại LM, OT và Training đi tiếp bước HR |
| 7 | Request type | Enum | Có | Loại đơn mà cấu hình đang áp dụng trỏ tới |
| 8 | Active definition version | Reference | Có | Bản đang live cho đơn mới nộp |
| 9 | Effective datetime | Datetime với timezone | Có | Thời điểm bản mới có hiệu lực cho đơn mới |
| 10 | Disable và Rollback reason | Text 500 ký tự | Theo cấu hình | Bắt buộc khi tắt hoặc quay về bản cũ để audit |
| 11 | Diff view | Hiển thị so sánh | Hiển thị | So sánh các bước và quy tắc giữa bản cũ và mới |
| 12 | Published và Activated by và at | Reference và datetime | Tự động | Người thao tác và thời điểm để audit |
<!-- DOCX_P0222 -->
Workflow: Không cần duyệt — ban hành và bật/tắt là thao tác quản trị có audit, có thể bổ sung bước duyệt rule nếu khách hàng yêu cầu.
<!-- DOCX_P0223 -->
Ràng buộc chính: Định nghĩa do developer khởi tạo và bất biến sau ban hành, không có màn hình tự vẽ luồng, một loại đơn tại một thời điểm chỉ có một bản live, thay đổi chỉ áp dụng cho đơn mới.
<!-- DOCX_P0224 -->
### Nộp đơn, hệ thống tự tìm chuỗi duyệt
<!-- DOCX_P0225 -->
Giải thích: Use case này phục vụ mọi nhân viên khi bấm nút Nộp trên đơn. Hệ thống trả lời ngay là đã nhận kèm mã theo dõi, rồi tự tìm chuỗi người duyệt trong nền dựa trên ảnh chụp cơ cấu tổ chức tại lúc nộp. Với đơn nhóm, hệ thống chờ hết lượt các Group Leader rồi mới chuyển sang các DLM, tương tự cho từng cấp, nên người dùng không cần tự chọn người duyệt.
<!-- DOCX_P0226 -->
Mô tả
<!-- DOCX_P0227 -->
Actor: Nhân viên, người tạo, người nộp, điều phối đơn nhóm
<!-- DOCX_P0228 -->
Trigger: Người dùng bấm Submit trên đơn nháp của bất kỳ loại đơn nào.
<!-- DOCX_P0229 -->
Điều kiện trước: Đơn nháp hợp lệ nghiệp vụ và người nộp đang active. Loại đơn đang được bật nhận đơn mới.
<!-- DOCX_P0230 -->
Luồng chính:
<!-- DOCX_P0231 -->
Người dùng bấm Submit, hệ thống kiểm tra nghiệp vụ cơ bản, chụp lại ảnh tổ chức và chính sách tại lúc nộp, trả ngay đã nhận kèm mã theo dõi.
<!-- DOCX_P0232 -->
Hệ thống xác định đơn vị chính của từng người trong đơn và dựng chuỗi duyệt từ cấp trên gần nhất đi lên.
<!-- DOCX_P0233 -->
Với đơn nhóm, hệ thống gộp các chuỗi thành một sơ đồ chung: mở hết lượt Group Leader trước, rồi tới toàn bộ DLM, rồi LM, rồi DGM, rồi GM, cuối cùng là bước HR nếu loại đơn yêu cầu.
<!-- DOCX_P0234 -->
Người ở cấp nào mà chính mình cũng nằm trong đơn thì được bỏ qua ở lượt của mình và duyệt tiếp từ cấp trên, nhưng vẫn duyệt được cho cấp dưới của mình trong cùng lượt.
<!-- DOCX_P0235 -->
Nếu tìm đủ người duyệt thì đơn chuyển sang chờ duyệt và mở việc cho lượt đầu, nếu thiếu cấp bắt buộc thì đơn báo lỗi route kèm lý do rõ ràng.
<!-- DOCX_P0236 -->
Điều kiện sau: Đơn có mã theo dõi để xem tiến trình. Chưa tìm xong chuỗi thì chưa có việc duyệt nào được mở.
<!-- DOCX_P0237 -->
Ngoại lệ: Loại đơn đang tắt thì nộp bị chặn ngay kèm thông báo. Người trong đơn thiếu đơn vị chính thì toàn bộ route báo lỗi, không mở việc rời rạc.
<!-- DOCX_P0238 -->
Ghi chú — cần khách hàng xác nhận: khi phòng có hai DGM thì cả hai có phải duyệt hay chỉ cần một người duyệt là đủ, và khi một Department có nhiều DLM thì rule chọn một deputy theo scoped primary hay yêu cầu tất cả deputy cùng approve và audit evidence ghi nhận thế nào.
<!-- DOCX_P0239 -->
Ghi chú — cần khách hàng xác nhận: đơn nhóm có cho phép approve hoặc reject từng participant riêng lẻ hay bắt buộc all-or-nothing toàn version, và sau khi submit thì có được thêm hoặc bớt participant mà không restart toàn workflow hay không.
<!-- DOCX_P0240 -->
Fields — Submit và chuỗi duyệt:
<!-- DOCX_TABLE_008 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Request number | Chuỗi duy nhất | Tự động | Số đơn hiển thị, không dùng lại khi hủy |
| 2 | Request version | Số nguyên | Tự động | Lần nộp 1, 2, 3 khi sửa và nộp lại |
| 3 | Participants | Danh sách | Có | Một người với đơn cá nhân, ít nhất hai người khác nhau với đơn nhóm |
| 4 | CreatedBy và SubmittedBy và Coordinator | Reference | Tự động | Người tạo, người nộp và điều phối đơn nhóm |
| 5 | Primary OU snapshot | Reference path | Tự động | Đơn vị chính của từng người tại lúc nộp |
| 6 | RoutingOperationId và State | UUID và Enum | Tự động | Mã theo dõi tìm chuỗi nền và trạng thái Nháp, Đang tìm chuỗi, Lỗi route, Chờ duyệt |
| 7 | Candidate IDs | Danh sách reference | Tự động | Người duyệt thực tế tại lúc nộp cho từng lượt |
| 8 | Stage barrier | Enum GL và DLM và LM và DGM và GM và HR | Tự động | Thứ tự mở lượt toàn đơn nhóm theo chuỗi từng người đã bỏ lượt của chính mình |
| 9 | Skip và fail reason | Text | Hiển thị | Lý do bỏ qua cấp thiếu hoặc báo lỗi route |
| 10 | Idempotency key và Correlation IDs | Chuỗi | Tự động | Chống nộp trùng khi bấm hai lần và liên kết tra cứu |
<!-- DOCX_P0241 -->
Workflow: Vào chuỗi duyệt của bản đã chụp tại lúc nộp, điểm bắt đầu theo cấp của người nộp trong đơn vị chính như Mục 3.4.
<!-- DOCX_P0242 -->
Ràng buộc chính: Nộp xong trả đã nhận ngay, tìm chuỗi chạy nền, thiếu cấp tùy chọn thì bỏ qua có lý do còn thiếu cấp bắt buộc thì báo lỗi trước khi mở việc, ảnh chụp sau nộp chỉ ảnh hưởng đơn nộp sau.
<!-- DOCX_P0243 -->
### Phê duyệt / Từ chối
<!-- DOCX_P0244 -->
Giải thích: Use case này phục vụ mọi người duyệt khi xử lý việc được giao. Người duyệt chỉ cần bấm một lần cho toàn bộ phần việc cùng cấp của mình, kể cả khi một quản lý duyệt cho nhiều người trong cùng đơn nhóm. Chỉ cần một lượt từ chối ở bất kỳ cấp nào thì cả đơn được trả về cho người nộp sửa và nộp lại.
<!-- DOCX_P0245 -->
Mô tả
<!-- DOCX_P0246 -->
Actor: Group Leader, DLM, LM, DGM, GM theo danh sách đã tìm ở 3.5.2
<!-- DOCX_P0247 -->
Trigger: Người duyệt mở việc đang chờ và chọn Duyệt hoặc Từ chối.
<!-- DOCX_P0248 -->
Điều kiện trước: Việc đang chờ ở lượt hiện tại và người duyệt thuộc danh sách của lượt đó. Đơn đang chờ duyệt, chưa bị trả về hay rút lại.
<!-- DOCX_P0249 -->
Luồng chính:
<!-- DOCX_P0250 -->
Người duyệt mở việc, xem danh sách phần việc gộp, những người được đại diện và ảnh chụp tổ chức tại lúc nộp.
<!-- DOCX_P0251 -->
Để duyệt thì nhập ý kiến nếu muốn rồi bấm Duyệt một lần cho toàn bộ phần việc cùng cấp.
<!-- DOCX_P0252 -->
Để từ chối thì bắt buộc nhập lý do rồi bấm Từ chối, hệ thống chặn từ chối không lý do.
<!-- DOCX_P0253 -->
Hệ thống ghi lại ai đã làm gì cho ai vào lúc nào, chống bấm trùng hai lần.
<!-- DOCX_P0254 -->
Nếu lượt hiện tại xong hết thì mở lượt kế tiếp và báo cho người duyệt tiếp theo, nếu bị từ chối thì cả đơn trả về và báo cho người nộp để sửa lại.
<!-- DOCX_P0255 -->
Điều kiện sau: Phần việc cùng cấp xong trong một lần bấm, tiến trình cập nhật đầy đủ, cấp khác vẫn phải duyệt riêng.
<!-- DOCX_P0256 -->
Ngoại lệ: Bấm hai lần liên tiếp thì lần hai trả kết quả lần một. Từ chối đơn đã duyệt xong thì bị chặn, phải dùng Hủy hoặc Điều chỉnh ở 3.5.5.
<!-- DOCX_P0257 -->
Ghi chú — cần khách hàng xác nhận: có cho phép bulk approve nhiều request khác nhau trên một màn hình hay không và hệ thống phải hiển thị đủ thông tin gì trước khi bulk approve, xử lý partial failure và double-click và retry và idempotency cho bulk approve thế nào.
<!-- DOCX_P0258 -->
Fields — Duyệt và từ chối:
<!-- DOCX_TABLE_009 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Task bundle ID | Chuỗi duy nhất | Tự động | Việc tới một hoặc nhiều phần việc cùng cấp đang chờ |
| 2 | Bundled obligations | Danh sách reference | Hiển thị | Các phần việc cùng người duyệt cùng cấp cùng đơn |
| 3 | Approver | Reference | Tự động | Người thực hiện thao tác |
| 4 | Canonical level | Enum | Hiển thị | Cấp của gói việc, khác cấp phải duyệt riêng |
| 5 | Decision | Enum Duyệt và Từ chối | Có | Lựa chọn của người duyệt |
| 6 | Comment | Text 1000 ký tự | Không | Tùy chọn khi duyệt |
| 7 | Reject reason | Text 1000 ký tự | Có | Bắt buộc khi từ chối, hiển thị cho người nộp |
| 8 | Idempotency key | Chuỗi | Có | Chống bấm trùng hai lần |
| 9 | Action timestamp và timezone | Datetime | Tự động | Thời điểm thao tác |
| 10 | Affected participants | Danh sách reference | Tự động | Toàn bộ người trong đơn bị ảnh hưởng khi từ chối |
| 11 | Revise link | Reference | Tự động | Link tạo bản sửa mới từ bản bị trả về |
| 12 | Correlation IDs | Chuỗi | Tự động | Liên kết đơn, version, việc và thao tác |
<!-- DOCX_P0259 -->
Workflow: Duyệt thì chuyển tiếp trong thứ tự lượt, lượt quản lý cuối xong thì sang bước HR nếu loại đơn yêu cầu hoặc sang Đã duyệt, từ chối thì kết thúc bản hiện tại.
<!-- DOCX_P0260 -->
Ràng buộc chính: Cùng người cùng cấp một lần bấm, khác cấp duyệt riêng, ý kiến duyệt tùy chọn còn lý do từ chối bắt buộc, không duyệt cho chính mình nhưng được duyệt cho cấp dưới.
<!-- DOCX_P0261 -->
### Rút và sửa lại đơn
<!-- DOCX_P0262 -->
Giải thích: Use case này phục vụ người nộp khi phát hiện sai sót sau khi đã nộp. Nếu đơn đang chạy thì rút lại để sửa ngay mà không cần chờ người duyệt trả về, nếu đơn đã bị trả về thì sửa trên bản sao mới. Mọi lần sửa đều chạy lại toàn bộ chuỗi duyệt từ đầu.
<!-- DOCX_P0263 -->
Mô tả
<!-- DOCX_P0264 -->
Actor: Người tạo, người nộp, điều phối đơn nhóm
<!-- DOCX_P0265 -->
Trigger: Phát hiện sai ngày, sai người trong đơn hoặc sai tệp đính kèm sau khi nộp, hoặc đơn đã bị trả về cần nộp lại.
<!-- DOCX_P0266 -->
Điều kiện trước: Rút lại chỉ khi đơn đang chạy và chưa qua lượt duyệt quản lý cuối. Sửa lại chỉ từ bản đã bị trả về hoặc đã rút.
<!-- DOCX_P0267 -->
Luồng chính:
<!-- DOCX_P0268 -->
Mở chi tiết đơn và bấm Rút lại khi đơn đang chạy, hoặc bấm Sửa lại khi đơn đã bị trả về.
<!-- DOCX_P0269 -->
Hệ thống đóng các việc đang chờ và sao thành bản nháp mới giữ dữ liệu cũ, liên kết bản trước để đối chiếu.
<!-- DOCX_P0270 -->
Người nộp sửa bản nháp, chỉ được đổi danh sách người khi còn ở nháp.
<!-- DOCX_P0271 -->
Bấm nộp lại thì hệ thống chụp ảnh tổ chức mới và tìm lại toàn bộ chuỗi từ đầu, không giữ kết quả duyệt cũ.
<!-- DOCX_P0272 -->
Bản cũ giữ nguyên để truy vết, bản mới chạy lại từ lượt đầu.
<!-- DOCX_P0273 -->
Điều kiện sau: Bản cũ đóng bất biến, bản nháp mới sẵn sàng sửa, không việc cũ nào còn hiệu lực.
<!-- DOCX_P0274 -->
Ngoại lệ: Rút sau lượt duyệt cuối thì bị chặn và hướng dẫn dùng Hủy hoặc Điều chỉnh ở 3.5.5. Sửa từ bản đã duyệt thì bị chặn.
<!-- DOCX_P0275 -->
Fields — Rút và sửa lại:
<!-- DOCX_TABLE_010 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Request version recalled | Reference | Tự động | Bản bị rút lại |
| 2 | Recalled by và at | Reference và datetime | Tự động | Người rút và thời điểm |
| 3 | Recall reason | Text 500 ký tự | Không | Tùy chọn, hiển thị tiến trình |
| 4 | New draft version | Reference | Tự động | Bản nháp mới sao từ bản đã rút hoặc bị trả về |
| 5 | Closed tasks | Danh sách reference | Tự động | Các việc bị đóng khi rút |
| 6 | Source rejected version | Reference | Tự động | Bản bị trả về nguồn khi sửa lại |
| 7 | Cloned fields | Danh sách | Tự động | Người trong đơn, ngày, tệp đính kèm được sao sang |
| 8 | Previous version link | Reference | Tự động | Liên kết bản cũ để đối chiếu |
| 9 | Editable in draft | Boolean | Hiển thị | Chỉ sửa danh sách người ở bản nháp, sau nộp bất biến |
| 10 | New RoutingOperationId | UUID | Tự động | Mã tìm chuỗi mới khi nộp lại |
| 11 | Lineage timeline | Hiển thị | Hiển thị | Chuỗi các bản để truy vết |
<!-- DOCX_P0276 -->
Workflow: Không cần duyệt — rút và sửa hiệu lực ngay, bản nộp lại chạy lại toàn bộ chuỗi duyệt từ đầu.
<!-- DOCX_P0277 -->
Ràng buộc chính: Chỉ rút trước lượt duyệt quản lý cuối, bản cũ không bao giờ bị ghi đè, bản sửa luôn chạy workflow từ đầu.
<!-- DOCX_P0278 -->
### Hủy và điều chỉnh sau duyệt
<!-- DOCX_P0279 -->
Giải thích: Use case này phục vụ người nộp khi kế hoạch đổi sau khi đơn đã duyệt, ví dụ nghỉ phép không đi nữa hoặc giờ OT duyệt sai. Hủy là đơn mới xin bỏ hiệu lực đơn cũ, nghỉ phép được hủy từng buổi còn loại khác hủy toàn đơn. Điều chỉnh là đơn mới xin sửa chênh lệch mà vẫn giữ phần đúng, hệ thống ghi bút toán bổ sung chứ không sửa bản gốc.
<!-- DOCX_P0280 -->
Mô tả
<!-- DOCX_P0281 -->
Actor: Người tạo, người nộp, điều phối đơn nhóm, HR vận hành với điều chỉnh
<!-- DOCX_P0282 -->
Trigger: Kế hoạch đổi sau khi đơn đã duyệt, hoặc phát hiện sai sót cần điều chỉnh tăng giảm.
<!-- DOCX_P0283 -->
Điều kiện trước: Đơn nguồn ở trạng thái đã duyệt. Kỳ downstream bị khóa thì giữ chờ chấp nhận.
<!-- DOCX_P0284 -->
Luồng chính:
<!-- DOCX_P0285 -->
Chọn đơn đã duyệt và tạo Hủy hoặc Điều chỉnh, nghỉ phép chọn từng buổi cần hủy, loại khác xác nhận hủy toàn đơn, điều chỉnh khai phần tăng giảm.
<!-- DOCX_P0286 -->
Nhập lý do và nộp, hệ thống chụp tổ chức và chính sách hiện tại.
<!-- DOCX_P0287 -->
Đơn hủy hoặc điều chỉnh chạy đủ các lượt duyệt như đơn thường.
<!-- DOCX_P0288 -->
Được duyệt thì toàn đơn hiển thị Đã hủy hoặc ghi thêm bút toán chênh lệch, bản gốc giữ nguyên để truy vết.
<!-- DOCX_P0289 -->
Hệ thống gửi bút toán đảo và chênh lệch cho bảng công và lương tiêu thụ.
<!-- DOCX_P0290 -->
Điều kiện sau: Bản gốc giữ Đã duyệt trong lịch sử, toàn đơn hiển thị Đã hủy khi đơn hủy được duyệt, downstream nhận đủ bút toán.
<!-- DOCX_P0291 -->
Ngoại lệ: Đơn hủy bị trả về thì đơn gốc vẫn hiệu lực bình thường. Kỳ đã khóa thì giữ chờ downstream chấp nhận.
<!-- DOCX_P0292 -->
Ghi chú — cần khách hàng xác nhận: sau final approval và đã tạo timesheet và payroll và document downstream thì ai được cancel và reopen và có phải reverse downstream trước hay workflow điều chỉnh tự xử lý theo transaction nào, và hủy đơn công tác có cần phê duyệt hay không.
<!-- DOCX_P0293 -->
Fields — Hủy và điều chỉnh:
<!-- DOCX_TABLE_011 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Source approved request | Reference | Có | Đơn đã duyệt nguồn cần hủy hoặc điều chỉnh |
| 2 | Scope | Enum từng phần và toàn đơn | Tự động | Nghỉ phép hủy từng buổi, OT và Travel và Training hủy toàn đơn |
| 3 | Leave segments | Grid Date và Period | Theo cấu hình | Buổi sáng, chiều, cả ngày từng ngày cần hủy với nghỉ phép |
| 4 | Delta fields | Cấu trúc theo loại đơn | Có | Phần tăng hoặc giảm khi điều chỉnh, ví dụ giờ OT chênh lệch |
| 5 | Reason | Text 1000 ký tự | Có | Lý do hủy hoặc điều chỉnh |
| 6 | New route snapshot | Reference | Tự động | Tổ chức và chính sách tại lần nộp mới |
| 7 | Approval state | Enum | Tự động | Trạng thái duyệt của đơn hủy hoặc điều chỉnh |
| 8 | Aggregate status | Enum Đã duyệt và Đã hủy | Tự động | Toàn đơn hiển thị Đã hủy khi đơn hủy được duyệt |
| 9 | Emitted facts | Danh sách reference | Tự động | Bút toán đảo và chênh lệch cho downstream |
| 10 | Consumer acceptance | Enum | Tự động | Chờ downstream chấp nhận khi kỳ đã khóa |
| 11 | Original snapshot ref | Reference | Tự động | Ảnh gốc bất biến để đối chiếu |
| 12 | Correlation IDs | Chuỗi | Tự động | Liên kết bản gốc, bản hủy và điều chỉnh |
<!-- DOCX_P0294 -->
Workflow: Hủy và điều chỉnh chạy đủ lượt duyệt như đơn thường, bị trả về thì giữ bản gốc, được duyệt thì ghi bút toán bổ sung.
<!-- DOCX_P0295 -->
Ràng buộc chính: Chỉ hủy và điều chỉnh sau duyệt bằng đơn liên kết, nghỉ phép hủy từng buổi còn lại hủy toàn đơn, bút toán bổ sung không sửa bản gốc, kỳ khóa thì chờ downstream chấp nhận.
<!-- DOCX_P0296 -->
### HR xác nhận cho Training/OT
<!-- DOCX_P0297 -->
Giải thích: Use case này phục vụ HR khi chốt đơn Training và OT đã qua hết các cấp quản lý. Training chỉ có một nút Ghi nhận, OT chỉ có một nút Xác nhận, HR không sửa được giờ hay nội dung đã duyệt. Chỉ cần một HR xác nhận là đơn xong.
<!-- DOCX_P0298 -->
Mô tả
<!-- DOCX_P0299 -->
Actor: Thành viên trực thuộc khối hành chính nhân sự (ADM)
<!-- DOCX_P0300 -->
Trigger: Đơn Training hoặc OT đã qua GM và chuyển sang chờ HR.
<!-- DOCX_P0301 -->
Điều kiện trước: Các lượt quản lý đã xong, việc HR đang chờ, danh sách HR không rỗng.
<!-- DOCX_P0302 -->
Luồng chính:
<!-- DOCX_P0303 -->
HR mở màn hình chờ xử lý, lọc đơn Training chờ ghi nhận hoặc OT chờ xác nhận.
<!-- DOCX_P0304 -->
HR xem ảnh chụp đơn gồm người trong đơn, các lượt đã duyệt và giờ OT đã duyệt ở chế độ chỉ xem.
<!-- DOCX_P0305 -->
HR kiểm tra hạn mức và chính sách, nhập ý kiến nếu muốn rồi bấm nút xác nhận duy nhất.
<!-- DOCX_P0306 -->
Hệ thống chuyển đơn sang Đã duyệt và ghi nhận HR đã làm vào tiến trình.
<!-- DOCX_P0307 -->
Dữ liệu downstream dùng giờ đã duyệt, sai lệch sau này đi Điều chỉnh ở 3.5.5.
<!-- DOCX_P0308 -->
Điều kiện sau: Đơn Đã duyệt, downstream được phép tiêu thụ, việc HR xong.
<!-- DOCX_P0309 -->
Ngoại lệ: Không có HR trong danh sách thì route đã báo lỗi trước khi mở việc. HR không sửa được giờ, phát hiện sai thì trả về toàn đơn.
<!-- DOCX_P0310 -->
Ghi chú — cần khách hàng xác nhận: HR có được sửa giờ và hệ số khi xác nhận OT hay không và cách xử lý sai lệch phát hiện tại bước HR xác nhận là bút toán điều chỉnh hay trả về cho originator sửa lại từ đầu.
<!-- DOCX_P0311 -->
Fields — HR ghi nhận và xác nhận:
<!-- DOCX_TABLE_012 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | HR task ID | Chuỗi duy nhất | Tự động | Việc HR đang chờ |
| 2 | Request ref | Reference | Hiển thị | Đơn Training hoặc OT đã qua GM |
| 3 | HR candidate list | Danh sách reference | Hiển thị | Thành viên trực thuộc khối hành chính nhân sự |
| 4 | Policy | Enum một người | Hiển thị | Một HR xác nhận là xong |
| 5 | Action | Enum Ghi nhận và Xác nhận | Có | Chỉ đúng một nút theo loại đơn |
| 6 | Comment | Text 1000 ký tự | Không | Tùy chọn |
| 7 | OT hours và rate snapshot | Số | Hiển thị | Giờ và hệ số đã duyệt, chỉ xem không sửa |
| 8 | Confirmed và Acknowledged by và at | Reference và datetime | Tự động | HR thực hiện và thời điểm |
| 9 | State after | Enum Đã duyệt | Tự động | Trạng thái kết thúc sau xác nhận |
| 10 | Edit block | Hiển thị | Tự động | Mọi sửa giờ đều bị chặn và ghi nhận |
| 11 | Timeline visibility | Boolean | Tự động | Luôn hiển thị trong tiến trình |
<!-- DOCX_P0312 -->
Workflow: HR là bước cuối sau GM của Training và OT, một người xác nhận là xong, không sửa nội dung, sai thì trả về toàn đơn.
<!-- DOCX_P0313 -->
Ràng buộc chính: HR chỉ thấy đúng một nút Ghi nhận hoặc Xác nhận, không sửa giờ đã duyệt, thiếu HR thì báo lỗi route trước khi mở việc.
<!-- DOCX_P0314 -->
### Hộp thư duyệt và tiến trình
<!-- DOCX_P0315 -->
Giải thích: Use case này phục vụ người duyệt trong việc xem còn bao nhiêu việc đang chờ và đơn đang ở lượt nào. Hộp thư dùng chung lọc theo loại đơn và lượt duyệt, còn tab Tiến trình cho thấy ai đã làm gì vào lúc nào theo đúng ảnh chụp tại lúc nộp.
<!-- DOCX_P0316 -->
Mô tả
<!-- DOCX_P0317 -->
Actor: Group Leader, DLM, LM, DGM, GM, HR ADM, Admin
<!-- DOCX_P0318 -->
Trigger: Người duyệt mở hộp thư chờ duyệt đầu ngày hoặc sau khi nhận email báo có việc.
<!-- DOCX_P0319 -->
Điều kiện trước: Người duyệt thuộc danh sách của ít nhất một việc đang chờ, hoặc là Admin có quyền xem toàn bộ.
<!-- DOCX_P0320 -->
Luồng chính:
<!-- DOCX_P0321 -->
Mở màn hình chờ duyệt dùng chung.
<!-- DOCX_P0322 -->
Lọc theo loại đơn, lượt duyệt, công ty và ngày nộp.
<!-- DOCX_P0323 -->
Xem danh sách gồm số đơn, loại đơn, số người trong đơn, lượt hiện tại và thời gian chờ lâu nhất.
<!-- DOCX_P0324 -->
Mở gói việc để xem phần việc gộp và ảnh chụp, rồi Duyệt hoặc Từ chối theo 3.5.3.
<!-- DOCX_P0325 -->
Mở tab Tiến trình của đơn để xem toàn bộ lịch sử ai đã làm gì.
<!-- DOCX_P0326 -->
Điều kiện sau: Người duyệt xử lý hết việc của mình, lượt duyệt đánh giá xong để mở lượt kế tiếp.
<!-- DOCX_P0327 -->
Ngoại lệ: Người vừa chuyển đơn vị sau lúc nộp vẫn thấy việc cũ theo ảnh chụp. Việc đã bị rút hoặc trả về thì rời khỏi hộp thư kèm thông báo.
<!-- DOCX_P0328 -->
Fields — Hộp thư và tiến trình:
<!-- DOCX_TABLE_013 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Request và version | Reference | Hiển thị | Đơn và lần nộp đang xem |
| 2 | Definition version snapshot | Reference | Hiển thị | Bản luồng đã chụp tại lúc nộp |
| 3 | Primary OU path snapshot | Hiển thị path | Hiển thị | Đơn vị chính tại lúc nộp của từng người |
| 4 | Obligation list | Danh sách | Hiển thị | Các lượt duyệt, quy tắc và người duyệt |
| 5 | Coverage map | Hiển thị | Hiển thị | Người được đại diện ở từng lượt và trạng thái |
| 6 | Stage barrier | Hiển thị | Hiển thị | Thứ tự mở lượt toàn đơn |
| 7 | Task bundles | Danh sách | Hiển thị | Gói việc và trạng thái chờ hay xong |
| 8 | Timeline entries | Danh sách | Hiển thị | Ai làm gì cho ai khi nào kèm ý kiến |
| 9 | Skip và fail reasons | Text | Hiển thị | Lý do bỏ qua cấp hoặc lỗi route |
| 10 | Filters | Dropdown và ngày | Không | Lọc theo loại đơn, lượt, công ty, ngày nộp |
| 11 | Row action | Nút Duyệt và Từ chối | Có | Mở gói việc để xử lý theo 3.5.3 |
| 12 | Waiting since và Current name alias | Datetime và chuỗi | Hiển thị | Thời gian chờ và tên hiện tại nếu khác ảnh chụp |
<!-- DOCX_P0329 -->
Workflow: Không cần duyệt để tra cứu — thao tác trên gói việc chạy theo chuỗi duyệt của đơn.
<!-- DOCX_P0330 -->
Ràng buộc chính: Người duyệt chỉ thấy việc mình thuộc danh sách lúc nộp, lịch sử và báo cáo dựng từ ảnh chụp chứ không tính lại từ dữ liệu hiện tại, chuyển đơn vị sau nộp không đổi việc đang chạy.
<!-- DOCX_P0331 -->
## Business Rules
<!-- DOCX_TABLE_014 -->
| Rule | Chi tiết |
| --- | --- |
| Definition seeded immutable | Developer seed tạo definition version, immutable sau Publish, không có designer UI |
| Activation trỏ version | Một request type tại một thời điểm trỏ đúng một definition version live, hỗ trợ disable và rollback không rewrite history |
| Whitelist evaluator | Steps dùng evaluator keys và parameters whitelist, không bao giờ chạy arbitrary scripts |
| Step type | Step type chỉ Approval hoặc Review, Review cho HR Acknowledge và Confirm |
| Completion policy explicit | Mọi step explicit AnyOne hoặc All hoặc Quorum, DLM và DGM All, HR ADM AnyOne |
| Typed OU và role selector | Definitions reference OU scope và role selectors, không bao giờ fixed person PER |
| Sáu definitions seed inactive | Leave Primary branch, Individual OT Primary tới GM cộng ADM HR Confirm, Individual Travel Primary tới GM, Group Travel every Primary tới GM, Individual Training Primary cộng ADM HR Acknowledge, Group Training every Primary cộng ADM HR Acknowledge |
| Individual một participant một Primary | Đơn cá nhân đúng một participant và đúng một effective Primary OU tại Submit |
| Group ít nhất hai participants | Đơn nhóm ít nhất hai unique participants, mỗi participant đúng một effective Primary OU |
| Start trên role | Start ở cấp trên gần nhất trên role của participant trong Primary branch |
| Group Leader tới DLM cha | Primary Group đi Group Leader tới DLM của Department cha tới LM tới DGM tới GM |
| Department tới LM | Primary Department đi DLM tới LM tới DGM tới GM |
| Stage barrier toàn request | Mở mọi Group Leader rồi mọi DLM rồi mọi LM rồi mọi DGM rồi GM rồi HR action |
| DLM và DGM All | Mọi effective holder phải approve, cùng approver cùng level một bundled action |
| Khác level action riêng | Cùng approver khác level phải action riêng cho từng level |
| Một reject reject toàn version | Một Reject ở bất kỳ Approval nào reject toàn request version bất kể policy |
| Missing optional skip | Thiếu Group Leader và DLM và DGM ghi Skipped có reason |
| Missing mandatory fail | Thiếu mandatory LM và GM hoặc HR candidate fail routing trước khi mở task |
| Self-coverage skip | Coverage của chính mình skip và bắt đầu cấp trên, manager được duyệt subordinate coverage |
| Creator không loại toàn cục | Creator và Coordinator và Submitter chỉ bị chặn self-coverage, vẫn duyệt subordinate coverage |
| DGM requester cross-review | DGM requester cần mọi peer DGM rồi GM, không peer thì tới GM |
| GM requester cross-review | GM requester cần mọi DGM, không DGM thì RouteFailed vì GM không tự duyệt |
| Training HR Acknowledge AnyOne | Mọi active direct member ADM, child OU excluded, action Acknowledge only comment tùy chọn |
| OT HR Confirm AnyOne | Mọi active direct member ADM, action Confirm only comment tùy chọn, HR không edit approved hours |
| Submit 202 Accepted | Submit trả 202 Accepted và RoutingOperationId, Identity resolution bounded pages và checkpoints |
| Không task sớm | Không task actionable tới khi toàn snapshot và graph succeed |
| Approve comment tùy chọn reject bắt buộc | Approve và Acknowledge comment tùy chọn, Reject reason bắt buộc |
| Recall trước final | Recall chỉ trước final management obligation, đóng active attempt Recalled và tạo draft version mới |
| Cancellation linked | Sau final dùng linked Cancellation resolve theo organization và policies tại submit mới, Leave partial segment còn lại full |
| Correction append-only | Correction chạy current route và emit append-only delta và reversal facts, không mutate original snapshot |
| Snapshot bất biến | Submit snapshot identity và Primary path và role và assignment và source versions và candidate IDs và graph, changes sau Submit chỉ ảnh hưởng version mới |
| Historical render từ snapshot | Historical detail và report và PDF và ledger không render hay recalc từ current master data, tên hiện tại chỉ alias riêng |
| Audit mọi mutation | Mọi mutation preserve actual actor và represented participants và request và version và task và obligation links và snapshot và timestamps |
| Signature giai đoạn một | Chỉ lưu policy và evidence reference và verifier interface, chưa tích hợp CA provider |
<!-- DOCX_P0332 -->
Ghi chú — cần khách hàng xác nhận: SLA tính theo working hour hay calendar hour của timezone và calendar nào và reminder và escalation gửi ở mốc nào, có auto-approve hay auto-reject hay tuyệt đối không, và golden workflow set nào phải được UAT gồm sequential và parallel và quorum và absent approver và escalation và return-resubmit và recall và reject và cancel sau final và rule đổi giữa chừng.
<!-- DOCX_P0333 -->
Ghi chú — cần khách hàng xác nhận: có cho insert hoặc remove ad-hoc approver và skip step hoặc override routing hay không và role nào được làm với reason và evidence và approval và report ngoại lệ ra sao, và routing được quyết định theo company và department và location và employee type và amount và request type hay risk level với rule precedence thế nào khi nhiều rule cùng match.
<!-- DOCX_P0334 -->
Ghi chú — cần khách hàng xác nhận: workflow rule có version và effective date thế nào và request đang chạy dùng snapshot lúc submit hay chuyển sang rule mới, thay đổi rule có cần approval hay không, và maker-checker và segregation of duties áp dụng cho module nào khi người tạo và người hưởng lợi và người import và người chỉnh calculation có bị cấm approve chính record đó hay không.
<!-- DOCX_P0335 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_015 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| RequestSubmitted | Approvers của stage đầu | RequestedFor và Coordinator và CreatedBy và SubmittedBy |
| RoutingFailed | Originator và Admin vận hành | HR vận hành theo cấu hình |
| ApprovalTaskActivated | Approvers của bundle ready hiện tại | Không CC full roster, RequestedFor và Coordinator nhận summary riêng theo RLS |
| RequestRejected | RequestedFor và Coordinator và CreatedBy | Mọi approver đã tham gia |
| HrReviewPending Training | Mọi HR candidate ADM | RequestedFor và Coordinator summary riêng |
| HrConfirmPending OT | Mọi HR candidate ADM | RequestedFor và Coordinator summary riêng |
| RequestApproved | RequestedFor và Coordinator và CreatedBy | Mọi approver đã tham gia |
| RequestRecalled | Approvers đã tham gia | RequestedFor và Coordinator và CreatedBy |
| Cancellation và Correction status | Approvers hiện tại của cancellation và correction và RequestedFor | Mọi approver gốc đã tham gia để truy vết |
| ExportReady | Người yêu cầu export | Không CC roster, link recipient-bound short-lived gửi riêng từng recipient |
<!-- DOCX_P0336 -->
## Báo cáo
<!-- DOCX_P0337 -->
Báo cáo M01.01 phục vụ ba nhu cầu chính là vận hành route hàng ngày, truy vết audit khi khiếu nại, và đối soát ledger downstream. Mọi báo cáo render từ snapshot tại Submit cộng delta append-only, không recalc từ master hiện tại. Tên hiện tại khác snapshot chỉ hiển thị như alias riêng. Quyền xem theo authorized viewers gồm RequestedFor và participant và creator và submitter và Coordinator và current và historical candidate và actor và eligible HR reviewer và Admin có permission. Báo cáo tồn đọng theo stage giúp Admin thấy tắc nghẽn staffing mà không cần auto-escalate trong baseline. Báo cáo RouteFailed và retry giúp ops fix LM và GM và ADM staffing hoặc Identity lỗi rồi retry idempotent.
<!-- DOCX_TABLE_016 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Route snapshot report | Admin và HR vận hành | Definition version, Primary OU path, obligations, coverage, dependency DAG theo từng request version |
| 2 | Pending tasks by stage | Approver và Admin | Task bundle ready theo stage GL và DLM và LM và DGM và GM và HR, waiting since, policy |
| 3 | RouteFailed và retry log | Admin và HR vận hành | Reason fail, retry attempts, lease owner, return to draft, correlation IDs |
| 4 | Approval timeline audit | Authorized viewers | Decision, comment, reason, ActualActor, represented participants, snapshot refs, timestamps |
| 5 | HR Acknowledge và Confirm queue | HR ADM | Training PendingHrReview và OT PendingHrConfirm, candidate list, AnyOne status |
| 6 | Cancellation và Correction ledger | HR và Finance tiêu thụ | Source refs, delta và reversal facts, consumer acceptance, aggregate Cancelled |
<!-- DOCX_P0338 -->
## Thiết lập (Settings)
<!-- DOCX_P0339 -->
Thiết lập M01.01 là thao tác quản trị có audit, không đi workflow nghiệp vụ. Mọi thay đổi definition và activation đều có effective datetime và version lineage, request đang chạy giữ snapshot cũ. Diff view giữa version cũ và mới giúp HR và Admin đối chiếu steps và policy và terminal rule trước khi live. Disable tạm dừng submit mới nhưng giữ route đang chạy. Rollback trỏ về version cũ đã Published mà không xóa version lỗi. Routing retry và lease tuning gồm bounded pages và checkpoints và lease timeout và max attempts và return to draft. HR ADM membership chỉ xem để dự đoán candidate, không edit membership tại HRM vì Identity là nguồn sự thật.
<!-- DOCX_TABLE_017 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Quản trị workflow definition | Developer và Admin | Tạo draft, khai báo steps whitelist, publish immutable version |
| 2 | Activation theo request type | HR Administrator và Admin | Trỏ live version, effective datetime, disable, rollback, diff view |
| 3 | OU scope và role selectors | Admin | Typed selectors trỏ OU scope và canonical role, cấm fixed person |
| 4 | Completion policy | Admin | AnyOne và All và Quorum với threshold, DLM và DGM All, HR AnyOne |
| 5 | Routing retry và lease | Admin | Bounded pages, checkpoints, lease timeout, max attempts, return to draft |
| 6 | HR ADM membership view | HR vận hành | Xem active direct members ADM để dự đoán candidate, không edit membership tại HRM |
<!-- DOCX_P0340 -->
## Phụ thuộc
<!-- DOCX_P0341 -->
Workflow M01.01 phụ thuộc mô hình company và department và group và position và reporting line từ M02 qua Identity là nguồn sự thật, ma trận account và role và permission cùng các role HR và HR Manager và Admin Manager và OIM và FIN và DFM và FM, quyết định chữ ký số và CA provider và contract tại M07 cho ký thật, notification event foundation và outbox và recipient expansion ở M01.02, ledger và outbox-only Timesheet và Payroll integration cho tới khi có real consumer, calendar và roster và timezone và policy và rate versions để snapshot, audit và timeline cho authorized viewers, và golden test matrix cho sáu workflow M04 cùng Primary-only Group stage barrier và DLM và DGM All và DGM và GM cross-review và temporal snapshot và Reject và Revise và Recall và Cancellation và Correction và HR Acknowledge và Confirm và ledger và outbox và export.
<!-- DOCX_P0342 -->
Phụ thuộc Identity cho OU và membership và role và assignment versions, HRM không sở hữu OU và Position.
<!-- DOCX_P0343 -->
Phụ thuộc M02 cho company và department và group và position và reporting line nghiệp vụ.
<!-- DOCX_P0344 -->
Phụ thuộc ma trận account và role và permission cho candidate và viewer authorization.
<!-- DOCX_P0345 -->
Phụ thuộc M01.02 cho event và outbox và expand và delivery và link an toàn.
<!-- DOCX_P0346 -->
Phụ thuộc calendar và roster và timezone cho day type và policy snapshot.
<!-- DOCX_P0347 -->
Phụ thuộc policy và rate versions cho OT hệ số và leave entitlement snapshot.
<!-- DOCX_P0348 -->
Phụ thuộc ledger và outbox-only Timesheet và Payroll cho delta và reversal tiêu thụ.
<!-- DOCX_P0349 -->
Phụ thuộc M07 cho CA provider và contract ký số thật giai đoạn sau.
<!-- DOCX_P0350 -->
Phụ thuộc template assets đa locale đa company cho notification và export.
<!-- DOCX_P0351 -->
Phụ thuộc private storage và scan infra cho attachment và export files.
<!-- DOCX_P0352 -->
# M01.02 — Thông báo & Dịch vụ tài liệu
<!-- DOCX_P0353 -->
## Mục đích
<!-- DOCX_P0354 -->
M01.02 cung cấp ba nhóm dịch vụ dùng chung gồm thông báo theo sự kiện, quản lý attachment, và sinh PDF và Excel nền kèm chữ ký hiển thị. Mọi sự kiện workflow từ RequestSubmitted tới RoutingFailed tới ApprovalTaskActivated tới RequestRejected tới HrReviewPending tới HrConfirmPending tới RequestApproved tới RequestRecalled tới Cancellation và Correction status tới ExportReady đều chỉ ghi một deterministic event và outbox record trong cùng transaction nghiệp vụ, không gọi provider trong transaction. Worker nền expand recipients theo page và batch với uniqueness EventId cộng RecipientUserId cộng Channel, lease và retry và dead-letter và dedupe, delivery dùng credentials và templates cấu hình ngoài source. Attachment hỗ trợ phân loại file và metadata và link tới entity và version và uploader và time và malware scan và access control cùng limits và retention theo document class và version và lock cho final contract. PDF và Excel sinh nền theo snapshot và template version, streaming và authorization, group request PDF dùng actor và route snapshots và text approval evidence, signature image cá nhân chỉ hiển thị trực quan chứ không phải digital certificate, digital signature thật chờ thiết kế M07.
<!-- DOCX_P0355 -->
Vai trò nền tảng của M01.02 là đảm bảo action nghiệp vụ không bao giờ bị rollback do email tạm lỗi và không bao giờ gửi trùng khi worker retry, payload không bao giờ chứa full roster hay Reason hay credential hay Travel data nhạy cảm, link tới form luôn recipient-bound và short-lived và non-enumerable và vẫn kiểm tra request và task authorization khi mở, missing template thì Failed và Suppressed kèm operations alert chứ không replay lịch sử khi template bật sau, và mọi resend và download nhạy cảm đều audit.
<!-- DOCX_P0356 -->
Ghi chú — cần khách hàng xác nhận: với từng event và form thì danh sách To và CC cuối cùng là gì và bảng nguồn có được áp dụng nguyên trạng hay không, và người dùng có được opt-in và opt-out từng event hay không với quiet hours và timezone và language và notification preference mặc định quản trị ở cấp user hay company ra sao.
<!-- DOCX_P0357 -->
## Actors
<!-- DOCX_P0358 -->
Nhân viên, các cấp duyệt (Supervisor, DLM, LM, DGM, GM), HR, Admin, PIC Hậu cần, Hệ thống Identity, Hệ thống lưu trữ tệp, Worker xử lý nền và Provider dịch vụ ngoài — xem Mục 2.1.
<!-- DOCX_P0359 -->
## Sơ đồ Workflow
<!-- DOCX_P0360 -->
![Embedded DOCX image image2.png](assets-v2/image2.png)
<!-- DOCX_P0361 -->
Thông báo và dịch vụ tài liệu dùng chung
<!-- DOCX_P0362 -->
## Nguyên tắc outbox và event dùng chung
<!-- DOCX_TABLE_018 -->
| Nguyên tắc | Chi tiết |
| --- | --- |
| Một transaction một event | Workflow transaction chỉ ghi một deterministic event và outbox record, không gọi provider trong transaction |
| Expand theo page và batch | Worker expand audience theo page và batch có checkpoint, chịu tải bulk payslip publish và group roster lớn |
| Uniqueness chống trùng | Unique EventId cộng RecipientUserId cộng Channel, recipient trùng dedupe, retry idempotent không gửi hai email |
| Lease và retry và dead-letter | Lease chống worker trùng, retry backoff có max attempts, fail cuối vào dead-letter để ops xử lý |
| Recipient riêng không CC roster | Approver một delivery khi bundle mở, RequestedFor và Coordinator và CreatedBy summary theo RLS, participant và HR candidate delivery riêng, không CC full roster |
| Payload tối thiểu | Payload loại trừ full roster và Reason và credential và Travel data nhạy cảm, link an toàn thay vì dump dữ liệu |
| Link recipient-bound short-lived | Link non-enumerable, gắn recipient, hết hạn nhanh, vẫn check request và task authorization khi mở |
| Template ngoài source | Credentials, application access và template mapping đăng ký ngoài source, missing template Failed và Suppressed kèm ops alert |
| Không replay lịch sử | Không replay historically khi template bật sau, chỉ event mới dùng template mới |
| Attachment private và scan | Private storage, malware scan, limits loại và size và count, retention theo class, secure download và audit |
| Export theo snapshot | Background PDF và Excel theo snapshot và template version, streaming và authorization, phân biệt signature image và cryptographic signature |
<!-- DOCX_P0363 -->
## Use Cases
<!-- DOCX_P0364 -->
6 use case dưới đây gộp từ 13 use case bản full: các bước worker nền (tìm người nhận, ghi outbox, gửi theo lô, thử lại) được diễn giải thành một use case quan sát được duy nhất, còn link an toàn và khóa hợp đồng final chuyển thành chi tiết kỹ thuật ở Phụ lục A:
<!-- DOCX_TABLE_019 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Cấu hình mẫu thông báo (4.5.1) | Màn hình quản trị notification template (Admin) |
| Hệ thống tự gửi thông báo (4.5.2) | Hệ thống nền — không có màn hình, xem kết quả tại theo dõi delivery |
| Theo dõi gửi và gửi lại (4.5.3) | Màn hình theo dõi delivery (HR và Admin) |
| Tệp đính kèm (4.5.4) | Panel attachment trên form nghiệp vụ và màn hình quản trị limits và retention |
| Xuất PDF/Excel và chữ ký hiển thị (4.5.5) | Nút Export trên list và detail và màn hình quản trị export template |
| Trạng thái gửi payslip và cảnh báo mẫu thiếu (4.5.6) | Màn hình theo dõi delivery (HR payroll và Admin) |
<!-- DOCX_P0365 -->
→ 4 nhóm màn hình tổng cộng (Admin template 1 · Theo dõi delivery 1 · Attachment 1 · Export 1) và 1 use case worker nền.
<!-- DOCX_P0366 -->
### Cấu hình mẫu thông báo
<!-- DOCX_P0367 -->
Giải thích: Use case này phục vụ Admin trong việc đăng ký mẫu email cho từng loại đơn, từng sự kiện, từng ngôn ngữ và từng công ty. Mẫu có phiên bản và ngày hiệu lực rõ ràng, thư đã gửi giữ mẫu cũ để đối chiếu khi khiếu nại.
<!-- DOCX_P0368 -->
Mô tả
<!-- DOCX_P0369 -->
Actor: Admin, HR vận hành phối hợp soạn nội dung
<!-- DOCX_P0370 -->
Trigger: Cần bổ sung mẫu cho sự kiện, ngôn ngữ hoặc công ty mới, hoặc sửa nhận diện thương hiệu.
<!-- DOCX_P0371 -->
Điều kiện trước: Đã chốt danh sách sự kiện và địa chỉ gửi và tài sản thương hiệu theo công ty.
<!-- DOCX_P0372 -->
Luồng chính:
<!-- DOCX_P0373 -->
Admin chọn loại đơn, sự kiện, ngôn ngữ và công ty cần cấu hình.
<!-- DOCX_P0374 -->
Admin soạn tiêu đề và nội dung với các ô dữ liệu cho phép, không đưa danh sách người hay dữ liệu nhạy cảm vào mẫu.
<!-- DOCX_P0375 -->
Admin gán địa chỉ gửi, thương hiệu và ngày hiệu lực rồi ban hành bản mới, bản cũ giữ cho thư đã gửi.
<!-- DOCX_P0376 -->
Hệ thống kiểm tra ô dữ liệu thiếu và ngôn ngữ thiếu, lỗi nặng thì chặn ban hành.
<!-- DOCX_P0377 -->
Khi cần thì trỏ về bản cũ kèm lý do, không xóa bản lỗi.
<!-- DOCX_P0378 -->
Điều kiện sau: Sự kiện mới dùng mẫu mới, thư đã gửi giữ mẫu cũ, lịch sử mapping đủ để audit.
<!-- DOCX_P0379 -->
Ngoại lệ: Gửi khi thiếu mẫu ngôn ngữ thì dừng gửi kèm cảnh báo cho vận hành chứ không gửi sai ngôn ngữ.
<!-- DOCX_P0380 -->
Ghi chú — cần khách hàng xác nhận: template và ngôn ngữ và company branding và sender address và người được phép sửa template là gì, template có version và locale và company branding và effective date thế nào và ai draft và review và approve và publish và rollback và record cũ render theo version nào.
<!-- DOCX_P0381 -->
Fields — Notification template mapping:
<!-- DOCX_TABLE_020 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Form | Enum | Có | Leave, OT, travel, group travel, training, group training, payslip và các form M03 và M05 |
| 2 | Event | Enum | Có | Đã nộp, Lỗi route, Có việc mới, Bị trả về, Chờ HR, Đã duyệt, Đã rút, Hủy và Điều chỉnh, Xuất xong |
| 3 | Locale | Enum | Có | Ngôn ngữ gửi, ví dụ Việt và Anh, ngôn ngữ dự phòng khi thiếu |
| 4 | Company | Dropdown | Có | HL, HV và các company khác với thương hiệu riêng |
| 5 | Sender address | Email | Có | Địa chỉ gửi theo company và loại sự kiện |
| 6 | Subject template | Chuỗi 500 ký tự | Có | Tiêu đề với các ô dữ liệu cho phép |
| 7 | Body template | Text dài | Có | Nội dung với các ô dữ liệu, không chứa danh sách người hay dữ liệu nhạy cảm |
| 8 | Branding assets | Reference files | Theo cấu hình | Logo và màu và chân trang theo company |
| 9 | Version và effective date | Số và datetime | Tự động | Phiên bản tăng dần và ngày hiệu lực |
| 10 | Status | Enum Nháp và Ban hành và Quay về | Tự động | Trạng thái mapping phiên bản |
<!-- DOCX_P0382 -->
Workflow: Không cần duyệt workflow nghiệp vụ — là thao tác quản trị có audit, có thể bổ sung bước duyệt mẫu nếu khách hàng yêu cầu.
<!-- DOCX_P0383 -->
Ràng buộc chính: Mẫu theo loại đơn, sự kiện, ngôn ngữ và công ty, thông tin kết nối đăng ký ngoài mã nguồn, bản cũ giữ mẫu đã chụp, không gửi bù lịch sử khi bật mẫu sau.
<!-- DOCX_P0384 -->
### Hệ thống tự gửi thông báo
<!-- DOCX_P0385 -->
Giải thích: Mỗi khi đơn đổi trạng thái thì hệ thống ghi nhận rồi gửi dần, không gửi trùng, lỗi thì thử lại. Cụ thể, thao tác duyệt chỉ lưu một sự kiện và một phiếu gửi trong cùng lần lưu nên duyệt không bao giờ lỗi vì email, mỗi người nhận một email riêng theo đúng vai của mình, gửi hàng loạt vẫn theo lô có điểm tiếp tục, lỗi thoáng qua tự thử lại còn lỗi hẳn thì chuyển cho vận hành xử lý.
<!-- DOCX_P0386 -->
Mô tả
<!-- DOCX_P0387 -->
Actor: Hệ thống tìm người nhận, ghi phiếu gửi và worker gửi nền, Admin và HR vận hành xử lý hộp lỗi
<!-- DOCX_P0388 -->
Trigger: Mọi đổi trạng thái gồm nộp, duyệt, trả về, rút, sửa, hủy, điều chỉnh, HR xác nhận và yêu cầu xuất.
<!-- DOCX_P0389 -->
Điều kiện trước: Thao tác nghiệp vụ hợp lệ và sắp lưu. Danh sách sự kiện và mapping mẫu đã chốt.
<!-- DOCX_P0390 -->
Luồng chính:
<!-- DOCX_P0391 -->
Mỗi thao tác duyệt ghi một sự kiện và một phiếu gửi trong cùng lần lưu, không gọi email ngay nên email lỗi không làm hỏng nghiệp vụ.
<!-- DOCX_P0392 -->
Hệ thống tìm người nhận theo vai: người duyệt lượt đang chờ, người yêu cầu và người trong đơn nhận bản tóm tắt, một người nhiều vai chỉ nhận một email, không CC cả danh sách.
<!-- DOCX_P0393 -->
Worker gửi dần theo lô có điểm tiếp tục, gửi hàng nghìn payslip cũng không nghẽn, gửi lại không tạo email trùng.
<!-- DOCX_P0394 -->
Gửi lỗi thoáng qua thì thử lại theo lịch, quá số lần thì chuyển hộp lỗi cuối để vận hành gửi lại thủ công có ghi nhận.
<!-- DOCX_P0395 -->
Thiếu mẫu hoặc sai dữ liệu thì dừng gửi kèm cảnh báo cho admin, mẫu sửa sau chỉ dùng cho sự kiện mới.
<!-- DOCX_P0396 -->
Điều kiện sau: Mỗi người nhận có đúng một email, đợt gửi lớn có điểm tiếp tục, lỗi lộ rõ cho vận hành kèm đủ lượt thử.
<!-- DOCX_P0397 -->
Ngoại lệ: Người nhận rỗng thì dừng gửi kèm lý do và cảnh báo nếu là người nhận bắt buộc như người duyệt. Trùng mã sự kiện thì trả thành công không tạo trùng.
<!-- DOCX_P0398 -->
Ghi chú — cần khách hàng xác nhận: recipient được xác định tại thời điểm event hay lúc gửi và cách xử lý approver và delegate thay đổi và CC và BCC và distribution list và một người có nhiều role để tránh duplicate thế nào.
<!-- DOCX_P0399 -->
Ghi chú — cần khách hàng xác nhận: retry và backoff và maximum attempt và idempotency key của notification và document job là gì và làm sao tránh phát hành hai document khi worker retry, và bulk campaign hoặc payroll publish có rate limit và batching và cancel và resume thế nào cùng dashboard cần success và failure và pending và reconciliation total nào.
<!-- DOCX_P0400 -->
Ghi chú — cần khách hàng xác nhận: bounce và invalid address và provider rejection và delayed delivery và user complaint được ghi nhận và hiển thị và escalate ra sao và có cơ chế resend thủ công hay không, và retry và resend và bounce và failure và delivery tracking cần SLA nào.
<!-- DOCX_P0401 -->
Fields — Gửi thông báo nền:
<!-- DOCX_TABLE_021 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Event ID | UUID | Tự động | Mã sự kiện nguồn để chống trùng |
| 2 | Request và version và Event type | Reference và Enum | Tự động | Đơn, lần nộp và loại sự kiện để chọn người nhận |
| 3 | Originator set | Danh sách reference | Tự động | Người yêu cầu, người tạo, người nộp, điều phối nhận bản tóm tắt |
| 4 | Approver set | Danh sách reference | Tự động | Người duyệt của lượt đang chờ |
| 5 | Participant và HR và FIN set | Danh sách reference | Tự động | Người trong đơn nhóm, HR và kiểm soát tài chính nếu liên quan |
| 6 | Merged roles và RLS flag | Map và Boolean | Tự động | Gộp khi một người nhiều vai để chỉ gửi một email đúng nội dung |
| 7 | Outbox và Uniqueness key | Enum và chuỗi | Tự động | Phiếu gửi nền và mã chống gửi trùng khi thử lại |
| 8 | Page và batch và checkpoint và lease | Số và chuỗi | Tự động | Gửi email theo lô có điểm tiếp tục và chống hai worker trùng nhau |
| 9 | Delivery status và Failure reason và Template ref | Enum và text và reference | Tự động | Trạng thái từng người nhận, lý do lỗi và mẫu tại lúc sự kiện |
| 10 | Dead-letter và Resend audit | Datetime và reference | Theo cấu hình | Hộp lỗi cuối và người gửi lại thủ công |
<!-- DOCX_P0402 -->
Workflow: Tự động nền — không cần duyệt, người duyệt nhận một email khi việc của mình mở, danh sách người không CC chung.
<!-- DOCX_P0403 -->
Ràng buộc chính: Một lần lưu một sự kiện và một phiếu gửi, người nhận riêng không CC cả danh sách, gửi theo lô chống trùng, thử lại có giới hạn rồi chuyển hộp lỗi, gửi lại thủ công có audit.
<!-- DOCX_P0404 -->
### Theo dõi gửi và gửi lại
<!-- DOCX_P0405 -->
Giải thích: Use case này phục vụ HR và Admin khi cần biết email đã gửi chưa, gửi lúc nào, lỗi vì sao và cần gửi lại cho ai. Màn hình hiển thị trạng thái từng người nhận thay vì log chung chung, mọi lần gửi lại đều ghi nhận người thực hiện.
<!-- DOCX_P0406 -->
Mô tả
<!-- DOCX_P0407 -->
Actor: HR, Admin, người yêu cầu xuất
<!-- DOCX_P0408 -->
Trigger: Cần đối chiếu đã gửi duyệt hay payslip cho ai, hoặc người dùng báo không nhận được email.
<!-- DOCX_P0409 -->
Điều kiện trước: Sự kiện và lượt gửi tồn tại. Người xem chỉ thấy phạm vi được phân quyền.
<!-- DOCX_P0410 -->
Luồng chính:
<!-- DOCX_P0411 -->
Mở màn hình theo dõi và lọc theo sự kiện, loại đơn, số đơn, người nhận, trạng thái và khoảng thời gian.
<!-- DOCX_P0412 -->
Xem danh sách gồm người nhận, kênh, trạng thái, lý do lỗi, số lần thử lại và lúc gửi xong.
<!-- DOCX_P0413 -->
Mở chi tiết để xem mẫu đã dùng và link an toàn đã cấp.
<!-- DOCX_P0414 -->
Nếu lỗi thì bấm gửi lại kèm lý do, hệ thống tạo lượt mới và ghi nhận người gửi lại.
<!-- DOCX_P0415 -->
Gửi lại khi mẫu vẫn thiếu thì tiếp tục dừng kèm cảnh báo chứ không gửi bản sai.
<!-- DOCX_P0416 -->
Điều kiện sau: Lượt gửi xong hoặc dừng có lý do rõ, gửi lại đủ audit để đối chiếu.
<!-- DOCX_P0417 -->
Ngoại lệ: Xem lượt gửi ngoài phạm vi phân quyền thì bị chặn.
<!-- DOCX_P0418 -->
Fields — Màn hình delivery tracking:
<!-- DOCX_TABLE_022 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | EventId | UUID | Hiển thị | Sự kiện nguồn của các lượt gửi |
| 2 | Request number | Chuỗi | Hiển thị | Đơn liên quan để lọc |
| 3 | Recipient | Reference | Hiển thị | Người nhận từng lượt gửi |
| 4 | Channel | Enum email | Hiển thị | Kênh gửi |
| 5 | Delivery status | Enum Chờ và Đã gửi và Lỗi và Dừng | Hiển thị | Trạng thái hiện tại |
| 6 | Failure reason | Text | Hiển thị | Lý do lỗi hoặc dừng gửi |
| 7 | Retry count | Số nguyên | Hiển thị | Số lần đã thử lại |
| 8 | Sent time | Datetime | Hiển thị | Thời điểm gửi thành công |
| 9 | Template version | Reference | Hiển thị | Phiên bản mẫu đã dùng |
| 10 | Resend reason | Text 500 ký tự | Theo cấu hình | Bắt buộc khi gửi lại thủ công |
| 11 | Resend by và at | Reference và datetime | Tự động | Ghi nhận người gửi lại |
| 12 | Filter event và status và date | Dropdown và ngày | Không | Bộ lọc tra cứu |
<!-- DOCX_P0419 -->
Workflow: Không cần duyệt workflow nghiệp vụ — gửi lại là thao tác vận hành có audit.
<!-- DOCX_P0420 -->
Ràng buộc chính: Trạng thái, lý do lỗi, số lần thử và lúc gửi đủ cho từng người nhận, gửi lại có audit, payslip theo dõi riêng kỹ theo HR.
<!-- DOCX_P0421 -->
### Tệp đính kèm
<!-- DOCX_P0422 -->
Giải thích: Use case này phục vụ mọi nhân viên khi đính kèm chứng từ vào đơn hoặc hồ sơ như CV, bản hợp đồng đã ký và giấy tờ người phụ thuộc. Hệ thống lưu riêng tư có kiểm tra loại file, quét mã độc và giới hạn theo từng nhóm tài liệu, tài liệu nhạy cảm ghi nhận lượt tải.
<!-- DOCX_P0423 -->
Mô tả
<!-- DOCX_P0424 -->
Actor: Nhân viên, candidate, HR, Admin cấu hình limits
<!-- DOCX_P0425 -->
Trigger: Cần đính chứng từ vào đơn hoặc hồ sơ, hoặc upload bản hợp đồng đã ký.
<!-- DOCX_P0426 -->
Điều kiện trước: Đơn hoặc hồ sơ cần đính kèm tồn tại. Người upload có quyền upload vào đó.
<!-- DOCX_P0427 -->
Luồng chính:
<!-- DOCX_P0428 -->
Người upload chọn files trên panel đính kèm của đơn hoặc hồ sơ.
<!-- DOCX_P0429 -->
Hệ thống áp giới hạn loại, dung lượng và số lượng theo nhóm tài liệu và chặn file thực thi.
<!-- DOCX_P0430 -->
Hệ thống lưu riêng tư và chạy quét mã độc, file chưa quét xong chưa cho tải.
<!-- DOCX_P0431 -->
Người có quyền bấm tải qua link hết hạn nhanh, tài liệu nhạy cảm ghi nhận ai tải khi nào.
<!-- DOCX_P0432 -->
Hết hạn lưu thì hệ thống xóa hoặc archive theo nhóm tài liệu.
<!-- DOCX_P0433 -->
Điều kiện sau: File sạch sẵn sàng cho người duyệt xem, file nhiễm bị cách ly và báo vận hành.
<!-- DOCX_P0434 -->
Ngoại lệ: Vượt giới hạn thì chặn kèm thông báo rõ loại, dung lượng và số lượng nào. Tải không quyền thì từ chối và ghi nhận.
<!-- DOCX_P0435 -->
Ghi chú — cần khách hàng xác nhận: attachment cho phép loại file và kích thước và số lượng tối đa nào và có malware scan và password và encryption và signed URL expiry hay không và cấm gửi dữ liệu nhạy cảm qua kênh nào, và loại file và kích thước và số lượng tối đa và antivirus và retention và quyền download theo từng document type là gì.
<!-- DOCX_P0436 -->
Fields — Attachment record và panel:
<!-- DOCX_TABLE_023 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Entity ref | Reference | Có | Đơn hoặc hồ sơ và version mà file đính vào |
| 2 | Document class | Enum | Tự động | CV, hợp đồng đã ký, giấy tờ người phụ thuộc, ảnh nhân viên, chứng từ đơn và các nhóm khác |
| 3 | File name và mime | Chuỗi | Tự động | Tên gốc và định dạng detect, không tin extension mù quáng |
| 4 | File size và count | Số bytes và số nguyên | Tự động | Kiểm tra giới hạn dung lượng và số lượng theo nhóm |
| 5 | Classification | Enum | Theo cấu hình | Phân loại nhạy cảm để áp quyền xem và ghi nhận |
| 6 | Uploader và uploaded at | Reference và datetime | Tự động | Ai upload khi nào |
| 7 | Scan status | Enum Chưa quét và Sạch và Nhiễm | Tự động | Trạng thái quét mã độc |
| 8 | Access control | Danh sách role | Tự động | Ai được xem và tải theo nhóm và phân quyền |
| 9 | Retention until | Date | Tự động | Hạn lưu theo nhóm tài liệu |
| 10 | Download audit và link expiry | Reference và datetime | Tự động | Link tải hết hạn nhanh, ai tải khi nào với tài liệu nhạy cảm |
<!-- DOCX_P0437 -->
Workflow: Upload không cần duyệt workflow nghiệp vụ — quét mã độc quyết định cho tải, người duyệt xem file sạch trong chi tiết đơn.
<!-- DOCX_P0438 -->
Ràng buộc chính: Lưu riêng tư, quét mã độc, giới hạn loại và dung lượng và số lượng, hạn lưu theo nhóm, tải an toàn có ghi nhận, cấm file thực thi.
<!-- DOCX_P0439 -->
### Trạng thái gửi payslip và cảnh báo mẫu thiếu
<!-- DOCX_P0440 -->
Giải thích: Use case này phục vụ HR sau khi lương đã chốt và gửi phiếu lương qua email cho nhân viên. HR tra cứu biết ai đã gửi, ai chưa, ai lỗi để gửi lại đúng người, mỗi người chỉ thấy phiếu của mình. Khi mẫu chưa cấu hình thì hệ thống dừng gửi kèm cảnh báo cho admin và không gửi bù lịch sử khi đã sửa mẫu.
<!-- DOCX_P0441 -->
Mô tả
<!-- DOCX_P0442 -->
Actor: HR payroll, Admin
<!-- DOCX_P0443 -->
Trigger: Lương đã chốt và HR bấm gửi phiếu lương, hoặc worker gửi hàng loạt theo lịch. Vận hành phát hiện thiếu mẫu.
<!-- DOCX_P0444 -->
Điều kiện trước: Lương đã chốt, PDF phiếu lương đã xuất nền theo ảnh lương, người nhận thuộc phạm vi kỳ lương.
<!-- DOCX_P0445 -->
Luồng chính:
<!-- DOCX_P0446 -->
HR chọn kỳ lương và phạm vi rồi bấm gửi, hệ thống tạo đợt gửi hàng loạt theo danh sách lương.
<!-- DOCX_P0447 -->
Worker gửi dần theo lô, mỗi người nhận một email riêng kèm link phiếu lương của mình.
<!-- DOCX_P0448 -->
HR mở màn hình tra cứu, lọc theo kỳ, người và trạng thái để biết ai đã gửi, ai lỗi.
<!-- DOCX_P0449 -->
Gửi lại cho người lỗi có ghi nhận, người thiếu email thì dừng gửi kèm danh sách bổ sung.
<!-- DOCX_P0450 -->
Thiếu mẫu thì dừng gửi kèm cảnh báo cho admin, mẫu sửa sau chỉ dùng cho đợt mới.
<!-- DOCX_P0451 -->
Điều kiện sau: Mọi người trong phạm vi có trạng thái rõ, đủ audit gửi và gửi lại.
<!-- DOCX_P0452 -->
Ngoại lệ: Đổi phạm vi sau khi gửi thì chỉ gửi bổ sung phần mới, không gửi lại toàn bộ.
<!-- DOCX_P0453 -->
Ghi chú — cần khách hàng xác nhận: có cần delivery và open và read acknowledgement hoặc acknowledgement của employee cho policy và payslip và document nào hay không và bằng chứng và deadline được lưu ra sao, và payslip release có cần password và watermark và expiry link và audit download hay không.
<!-- DOCX_P0454 -->
Ghi chú — cần khách hàng xác nhận: khi placeholder thiếu hoặc null và template không có locale hoặc dữ liệu quá dài thì hệ thống block hay dùng fallback hay gửi cảnh báo và ai nhận exception, và notification body và generated document và delivery log được lưu bao lâu và ai được xem và tải lại và xóa và có legal hold và masking và audit export hay không.
<!-- DOCX_P0455 -->
Fields — Payslip tracking và cảnh báo mẫu thiếu:
<!-- DOCX_TABLE_024 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Payroll period và scope | Tháng năm và company và OU | Có | Kỳ lương và phạm vi cần gửi |
| 2 | Payslip file ref | Reference file riêng tư | Tự động | PDF phiếu lương theo ảnh lương từng người |
| 3 | Recipient employee | Reference | Tự động | Người nhận đúng phiếu lương của mình |
| 4 | Delivery status | Enum Chờ và Đã gửi và Lỗi và Dừng | Hiển thị | Trạng thái từng người |
| 5 | Failure và Suppression reason | Text | Hiển thị | Lý do lỗi hoặc dừng gửi |
| 6 | Sent time và link expiry | Datetime | Hiển thị | Lúc gửi xong và hạn link |
| 7 | Reconciliation totals | Số Đã gửi và Lỗi và Chờ | Hiển thị | Tổng đối soát đợt gửi |
| 8 | Resend reason và by và at | Text và reference và datetime | Theo cấu hình | Ghi nhận gửi lại |
| 9 | Missing scope | Form và event và locale và company | Hiển thị | Phạm vi mẫu còn thiếu |
| 10 | Ops alert ID và acknowledged | Chuỗi và reference | Tự động | Cảnh báo cho admin và xác nhận đã thấy |
| 11 | No replay flag | Boolean | Tự động | Luôn đúng, sự kiện cũ không gửi bù |
| 12 | Filters | Dropdown và chuỗi | Không | Lọc theo kỳ, người, trạng thái |
<!-- DOCX_P0456 -->
Workflow: Gửi payslip là thao tác HR có audit — worker gửi hàng loạt nền, gửi lại là vận hành có audit, thiếu mẫu thì dừng và cảnh báo.
<!-- DOCX_P0457 -->
Ràng buộc chính: Mỗi người một email riêng link phiếu của mình, theo dõi từng người có tổng đối soát, gửi lại có audit, thiếu mẫu dừng kèm cảnh báo và không gửi bù lịch sử.
<!-- DOCX_P0458 -->
## Business Rules
<!-- DOCX_TABLE_025 -->
| Rule | Chi tiết |
| --- | --- |
| Event catalog chuẩn | RequestSubmitted, RoutingFailed, ApprovalTaskActivated, RequestRejected, HrReviewPending, HrConfirmPending, RequestApproved, RequestRecalled, Cancellation và Correction status, ExportReady |
| Một transaction một event | Workflow transaction chỉ ghi deterministic event và outbox record, không gọi provider trong transaction |
| Expand paged | Worker expand audience theo page và batch có checkpoint và lease |
| Uniqueness chống trùng | Unique EventId cộng RecipientUserId cộng Channel, recipient trùng dedupe |
| Approver một delivery | Approver nhận một delivery khi task và bundle mở |
| Summary theo RLS | RequestedFor và Coordinator và CreatedBy nhận summary theo RLS |
| Delivery riêng không CC roster | Participant và HR candidate delivery riêng, không CC full roster |
| Payload tối thiểu | Payload loại trừ full roster và Reason và credential và Travel nhạy cảm |
| Link an toàn | Link recipient-bound, short-lived, non-enumerable, vẫn check request và task authorization khi mở |
| Template ngoài source | Credentials, application access và template mapping đăng ký ngoài source |
| Missing suppress và alert | Missing template Failed và Suppressed kèm operations signal, không replay lịch sử khi bật sau |
| Template theo form và event và locale và company | Mọi delivery resolve template theo bốn chiều này với version và effective date |
| Record cũ giữ version | Document và email cũ render theo template version snapshot, không dùng template mới |
| Delivery tracking per-recipient | Delivery status, failure reason, retry count, sent time cho từng recipient |
| Resend audit | Mọi resend thủ công audit by và at và reason |
| Retry lease dead-letter | Retry backoff max attempts lease-protected, fail cuối dead-letter |
| Payslip HR gửi sau verify | Pay slip HR gửi qua email sau khi payroll verify, HR theo dõi trạng thái đã gửi |
| Attachment private | Private storage cho mọi attachment, không public URL |
| Phân loại và metadata | Phân loại file, metadata, link entity và version, uploader và time |
| Malware scan gate | PendingScan chưa cho download, Clean mới cho, Infected cách ly và alert |
| Limits theo class | Giới hạn loại và size và count và retention theo từng document class |
| Version và lock final | Version lineage cho contract, final signed lock chống sửa, download audit |
| Export nền snapshot | Background PDF và Excel theo snapshot và template version, streaming và authorization |
| Group PDF evidence | Group request PDF dùng actor và route snapshots và text approval evidence |
| Tách image và CA | Signature image hiển thị tách cryptographic signature, PDF ghi rõ loại chứng thực |
| Secure download | Download qua signed link hết hạn nhanh, nhạy cảm audit |
| Không gửi nhạy cảm qua email | Dữ liệu nhạy cảm chỉ qua link an toàn, không dump vào body hay attachment email |
<!-- DOCX_P0459 -->
Ghi chú — cần khách hàng xác nhận: gửi email hay in-app notification hay cả hai và có cần SMS hay Teams hay không, và người dùng được gửi attachment trực tiếp trong email hay chỉ gửi link an toàn để kiểm soát dữ liệu nhạy cảm và dung lượng.
<!-- DOCX_P0460 -->
Ghi chú — cần khách hàng xác nhận: export và attachment có cần watermark và password và expiry link hoặc audit download hay không, và quy tắc document number theo company và module và year thế nào và sequence có được reuse khi void và xử lý concurrency và reset period ra sao.
<!-- DOCX_P0461 -->
Ghi chú — cần khách hàng xác nhận: notification body và generated document và delivery log được lưu bao lâu và ai được xem và tải lại và xóa và có legal hold và masking và audit export hay không, và bộ golden cases cần sign-off gồm multi-language và missing data và delegate recipient và duplicate event và attachment bị chặn và provider outage và retry và template rollback và document revision nào.
<!-- DOCX_P0462 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_026 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| RequestSubmitted | Approvers stage đầu | RequestedFor và Coordinator và CreatedBy summary riêng |
| RoutingFailed | Originator và Admin vận hành | HR vận hành theo cấu hình |
| ApprovalTaskActivated | Approvers bundle ready | Không CC roster, các bên khác nhận summary riêng |
| RequestRejected | RequestedFor và Coordinator và CreatedBy | Mọi approver đã tham gia |
| HrReviewPending Training | Mọi HR candidate ADM | RequestedFor và Coordinator summary |
| HrConfirmPending OT | Mọi HR candidate ADM | RequestedFor và Coordinator summary |
| RequestApproved | RequestedFor và Coordinator và CreatedBy | Mọi approver đã tham gia |
| RequestRecalled | Approvers đã tham gia | RequestedFor và Coordinator và CreatedBy |
| Cancellation và Correction status | Approvers hiện tại và RequestedFor | Approvers gốc để truy vết |
| ExportReady | Người yêu cầu export | Không CC, link riêng từng recipient |
| Payslip published | Từng employee trong payroll scope | Không CC, mỗi người link payslip riêng |
<!-- DOCX_P0463 -->
## Báo cáo
<!-- DOCX_P0464 -->
Báo cáo M01.02 phục vụ ba nhu cầu chính là đối soát giao nhận per-recipient, xử lý dead-letter và suppression, và kiểm kê attachment và export. Mọi delivery tracking hiển thị recipient và channel và status Queued và Sent và Failed và Suppressed cùng failure reason và retry count và sent time và template version. Payslip reconciliation hiển thị Sent và Failed và Pending totals theo payroll period và scope để HR resend đúng người. Dead-letter queue giữ failure history và payload ref để ops resend hoặc discard có audit. Suppression report theo form và event và locale và company giúp Admin đóng gaps template mà không replay lịch sử. Attachment inventory giữ uploader và scan status và retention until và download audit cho tài liệu nhạy cảm.
<!-- DOCX_TABLE_027 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Delivery tracking per event | HR và Admin | EventId, recipient, channel, status, failure reason, retry count, sent time, template version |
| 2 | Payslip publish reconciliation | HR payroll | Payroll period, scope, Sent và Failed và Pending totals, per-employee status, resend audit |
| 3 | Dead-letter queue | Admin ops | Delivery fail cuối, failure history, payload ref, resend và discard audit |
| 4 | Suppression và missing template | Admin ops | Form và event và locale và company missing, ops alerts, fix versions, no replay flag |
| 5 | Attachment inventory | HR và Admin | Entity, document class, uploader, scan status, retention until, download audit |
| 6 | Export jobs | Người yêu cầu và Admin | Job ID, type, snapshot ref, template version, file ref, ExportReady link, downloads |
<!-- DOCX_P0465 -->
## Thiết lập (Settings)
<!-- DOCX_P0466 -->
Thiết lập M01.02 là thao tác quản trị có audit cho template và resolver và worker và link và attachment và export và payslip. Template mapping theo form và event và locale và company với placeholders whitelist và branding và version và effective date, publish và rollback không replay lịch sử. Resolver rules gồm originator và approver và participant và HR và FIN và role với RLS summary và dedupe multi-role. Worker tuning gồm page size và batch size và lease timeout và backoff và max attempts và dead-letter retention để chịu tải bulk payslip. Secure link policy gồm token length và expiry ngắn và single-use flag và authorization recheck khi mở. Attachment limits và retention theo document class gồm loại và size và count và scan policy và download expiry. Export template gồm PDF và Excel mẫu với image zone và CA zone labels và streaming threshold. Payslip config gồm scope và password và watermark flags và reconciliation dashboard và resend permission.
<!-- DOCX_TABLE_028 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Notification template mapping | Admin | Form và event và locale và company, subject và body placeholders whitelist, branding, version và effective date, publish và rollback |
| 2 | Recipient resolver rules | Admin | Originator và approver và participant và HR và FIN và role, RLS summary, dedupe multi-role |
| 3 | Outbox và worker tuning | Admin | Page size, batch size, lease timeout, backoff policy, max attempts, dead-letter retention |
| 4 | Secure link policy | Admin | Token length, expiry ngắn, single-use flag, authorization recheck |
| 5 | Attachment limits và retention | Admin và HR | Loại và size và count và retention theo document class, scan policy, secure download expiry |
| 6 | Export template | Admin | PDF và Excel mẫu theo form và report, image zone và CA zone labels, streaming threshold |
| 7 | Payslip publish config | HR payroll và Admin | Payroll scope, password và watermark flags, reconciliation dashboard, resend permission |
<!-- DOCX_P0467 -->
## Phụ thuộc
<!-- DOCX_P0468 -->
M01.02 phụ thuộc event catalog và deterministic EventId và outbox của M01.01, recipient attributes và role membership từ Identity qua M02, template assets và locale và company branding từ khách hàng, credentials và application access provider email cấu hình ngoài source, private storage và malware scan infra, export rendering engine hỗ trợ streaming và snapshot, chữ ký số và CA provider và contract tại M07 cho ký thật, payroll verify và snapshot lương tại M05 cho payslip publish, ledger và outbox-only Timesheet integration cho Cancellation và Correction status, audit và RLS cho delivery tracking và attachment download và export download, và golden cases multi-language và missing data và delegate recipient và duplicate event và attachment chặn và provider outage và retry và template rollback và document revision để sign-off.
<!-- DOCX_P0469 -->
Phụ thuộc M01.01 cho deterministic event và outbox và route snapshot và timeline.
<!-- DOCX_P0470 -->
Phụ thuộc Identity qua M02 cho recipient attributes và role membership và RLS.
<!-- DOCX_P0471 -->
Phụ thuộc khách hàng cho To và CC matrix và template nội dung và branding assets.
<!-- DOCX_P0472 -->
Phụ thuộc provider email ngoài cho delivery qua credentials ngoài source.
<!-- DOCX_P0473 -->
Phụ thuộc private storage cho attachment và export files và payslip PDFs.
<!-- DOCX_P0474 -->
Phụ thuộc malware scan cho Clean gate trước download và chèn PDF.
<!-- DOCX_P0475 -->
Phụ thuộc export engine cho paged query và streaming dữ liệu lớn.
<!-- DOCX_P0476 -->
Phụ thuộc M05 payroll verify và snapshot lương cho payslip publish đúng số.
<!-- DOCX_P0477 -->
Phụ thuộc M07 CA provider và contract cho digital signature thật.
<!-- DOCX_P0478 -->
Phụ thuộc audit và RLS cho tracking và download nhạy cảm.
<!-- DOCX_P0479 -->
Phạm vi loại trừ explicit của M01 trong giai đoạn này
<!-- DOCX_P0480 -->
Workflow designer kéo thả cho end user không thuộc scope, definition do developer seed và Admin activation.
<!-- DOCX_P0481 -->
Arbitrary scripts trong step không thuộc scope, chỉ whitelist evaluator keys và parameters.
<!-- DOCX_P0482 -->
Fixed-person selector trỏ tới PER cụ thể không thuộc scope, chỉ OU scope và role selector.
<!-- DOCX_P0483 -->
Delegation và reassignment API và UI không expose như feature hoàn chỉnh trong M04.01 tới M04.06, primitives giữ dormant.
<!-- DOCX_P0484 -->
Reminder và escalation và SLA và auto-approve và auto-reject không thuộc baseline M04.01 tới M04.06.
<!-- DOCX_P0485 -->
In-app notification không thuộc baseline, baseline là email qua provider ngoài với outbox và dedupe.
<!-- DOCX_P0486 -->
Real CA và legal signature không tích hợp trong giai đoạn một, chỉ lưu policy và evidence reference và verifier interface chờ M07.
<!-- DOCX_P0487 -->
Group OT không thuộc sáu definitions seed, chỉ Individual OT cộng Group Travel và Group Training.
<!-- DOCX_P0488 -->
Travel expense và claim và booking money không thuộc M01, chỉ route và notification và document của travel request.
<!-- DOCX_P0489 -->
Training cost và budget và attendance không thuộc M01, chỉ route và HR Acknowledge và document.
<!-- DOCX_P0490 -->
Payroll calculation không thuộc M01, Timesheet và Payroll integration là ledger và outbox-only cho tới khi có real consumer.
<!-- DOCX_P0491 -->
Ghi chú — cần khách hàng xác nhận: danh sách loại trừ trên có cần đưa bất kỳ mục nào vào giai đoạn một hay không, đặc biệt là reminder và escalation và in-app notification và Group OT và travel expense, và nếu đưa vào thì ưu tiên mục nào trước với effective date nào.
<!-- DOCX_P0492 -->
Bộ golden cases đề xuất cho UAT và sign-off
<!-- DOCX_P0493 -->
Sáu workflow M04 gồm Leave và Individual OT và Individual Travel và Group Travel và Individual Training và Group Training chạy end-to-end từ submit tới approved.
<!-- DOCX_P0494 -->
Primary-only Group với participants cùng một Primary OU để kiểm tra gộp obligation đúng.
<!-- DOCX_P0495 -->
Stage barrier all Group Leader tới all DLM tới all LM tới all DGM tới GM tới HR để kiểm tra mở stage đúng thứ tự.
<!-- DOCX_P0496 -->
DLM và DGM All với nhiều holders để kiểm tra mọi holder phải approve và bundle một action.
<!-- DOCX_P0497 -->
DGM và GM cross-review gồm DGM requester cần peers rồi GM và GM requester cần mọi DGM.
<!-- DOCX_P0498 -->
Self-coverage skip gồm manager duyệt subordinate coverage và chặn self-coverage.
<!-- DOCX_P0499 -->
Mandatory-holder failure gồm thiếu LM và GM và HR candidate dẫn tới RouteFailed và retry.
<!-- DOCX_P0500 -->
HR actions gồm Training Acknowledge AnyOne và OT Confirm AnyOne không edit giờ.
<!-- DOCX_P0501 -->
Reject và Revise gồm một reject reject toàn version và revise clone version mới route lại toàn graph.
<!-- DOCX_P0502 -->
Recall và Cancellation và Correction gồm recall trước final, cancellation Leave partial và full cho OT và Travel và Training, correction append-only delta và reversal.
<!-- DOCX_P0503 -->
Temporal transfer snapshot gồm transfer OU giữa workflow giữ route cũ và ledger dùng Activity OU mới.
<!-- DOCX_P0504 -->
Batching và outbox và export gồm bulk payslip paged và dedupe EventId cộng Recipient cộng Channel và ExportReady link an toàn.
<!-- DOCX_P0505 -->
Multi-language gồm Việt và Anh fallback khi missing locale.
<!-- DOCX_P0506 -->
Missing data gồm placeholder null và data quá dài và template missing dẫn tới suppress và ops alertDelegate recipient và duplicate event gồm dedupe multi-role và retry idempotent không gửi hai email.
<!-- DOCX_P0507 -->
Attachment bị chặn gồm executable và oversize và Infected scan và password file theo class.
<!-- DOCX_P0508 -->
Provider outage và retry gồm backoff và dead-letter và resend thủ công audit.
<!-- DOCX_P0509 -->
Template rollback gồm publish version mới lỗi và rollback về version cũ không replay lịch sử.
<!-- DOCX_P0510 -->
Document revision gồm final contract lock và correction delta giữ original snapshot.
<!-- DOCX_P0511 -->
Ghi chú — cần khách hàng xác nhận: bộ golden cases trên có đủ để sign-off hay cần bổ sung case thực tế của khách hàng như roster giàn khoan và timezone giàn và multi-leg travel và no-show và waiver chứng chỉ, và ai là owner cung cấp organization hierarchy và approver matrix và workflow diagrams cho từng form và originator level cùng delegation và escalation và SLA và exception policy.
<!-- DOCX_P0512 -->
# M01.03 — Tích hợp nền tảng EAP
<!-- DOCX_P0513 -->
## Mục đích
<!-- DOCX_P0514 -->
M01.03 định nghĩa yêu cầu tích hợp giữa HRM và nền tảng ứng dụng doanh nghiệp tập trung (Enterprise Application Platform, gọi tắt là EAP). EAP là nền tảng cung cấp xác thực và định danh tập trung cho mọi ứng dụng đăng ký, đồng thời cung cấp thông tin người đăng nhập như thuộc department nào, giữ job title và role gì trong org chart. HRM là một ứng dụng đăng ký trên EAP: tiêu thụ feed đồng bộ OU và user và nhóm và ủy quyền, dùng SSO và session của EAP, nhận callback xóa và restore và clone và thay thế, gửi email qua hàng đợi trung tâm. Phạm vi EAP gồm Organization Unit Management, User Management, User Group Management, Delegation Management, Application Management, Access Control, Email Notification, In App Notification ở mức optional, File management ở mức optional.
<!-- DOCX_P0515 -->
## Actors
<!-- DOCX_P0516 -->
EAP Admin, HRM System, Registered Application, Người được ủy quyền (Delegate), External User, Hệ thống Identity nguồn (Local và Azure AD) — xem Mục 2.1.
<!-- DOCX_P0517 -->
## Sơ đồ Workflow
<!-- DOCX_P0518 -->
![Embedded DOCX image image3.png](assets-v2/image3.png)
<!-- DOCX_P0519 -->
Sơ đồ đồng bộ EAP
<!-- DOCX_P0520 -->
![Embedded DOCX image image4.png](assets-v2/image4.png)
<!-- DOCX_P0521 -->
Sơ đồ ủy quyền EAP
<!-- DOCX_P0522 -->
## Nguyên tắc tích hợp
<!-- DOCX_P0523 -->
EAP là nguồn sự thật duy nhất về identity: HRM không tự tạo user nội bộ trùng với EAP, chỉ lưu reference và snapshot phục vụ resolve route.
<!-- DOCX_P0524 -->
Mọi thay đổi OU và user được đẩy qua đồng bộ tự động định kỳ và admin manual push, HRM áp dụng theo version nhận được.
<!-- DOCX_P0525 -->
Mọi action quản trị identity trên EAP đều log actor và thời điểm, HRM lưu audit tương ứng cho callbacks đã xử lý.
<!-- DOCX_P0526 -->
Ủy quyền đăng ký tập trung trên EAP theo ngày và nửa ngày, HRM chỉ tiêu thụ và áp policy riêng, không tự định nghĩa delegation song song.
<!-- DOCX_P0527 -->
Email của HRM đi qua hàng đợi trung tâm của EAP theo template set đã gán, giữ nguyên nguyên tắc outbox và dedupe của M01.02.
<!-- DOCX_TABLE_029 -->
| Nguyên tắc | Chi tiết |
| --- | --- |
| EAP là nguồn sự thật identity | OU và user và membership hiệu lực do EAP quản, HRM chỉ reference và snapshot tại Submit |
| Đồng bộ kép auto và manual | OU và user được gửi định kỳ tự động và admin manual push khi cần gấp |
| Callback có version và audit | Mọi callback xóa và restore và clone và thay thế đều có version và log actor và time |
| Một delegate mỗi ngày | Mỗi ngày ủy quyền chỉ định một delegated user, hỗ trợ nửa ngày |
| Tiêu thụ theo policy module | HRM quyết định quyền của delegate theo policy từng module, ví dụ chặn lương và phụ cấp |
| Session không quá validity | Login session re-check định kỳ, không vượt quá user và delegation validity period |
| Template set theo app | Mỗi ứng dụng đăng ký được gán set email templates riêng trên EAP |
| Optional tách bạch | In-app notification và file management là optional, không chặn luồng chính khi chưa dùng |
<!-- DOCX_P0528 -->
## Use Cases
<!-- DOCX_P0529 -->
10 use case dưới đây bao phủ toàn bộ chức năng chính của EAP mà HRM tiêu thụ, mỗi use case là một mục tự chứa theo đúng mẫu chuẩn V1 (gồm Giải thích, Mô tả 5–8 bước, Bảng fields 5 cột, Workflow và Ràng buộc chính):
<!-- DOCX_TABLE_030 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Đồng bộ OU (5.5.1) · Trash và soft-delete callback và restore (5.5.3) · Clone quyền và thay thế user (5.5.4) · Nhóm người dùng và phân quyền theo app và mass assignment (5.5.5) | Màn hình quản trị EAP Admin portal (Quản lý OU, User, Group & Phân quyền) |
| Đăng ký ứng dụng và callbacks (5.5.8) | Màn hình cấu hình tích hợp ứng dụng (EAP Admin portal) |
| Đăng ký ủy quyền EAP (5.5.6) | Màn hình đăng ký ủy quyền tập trung (EAP Delegation portal) |
| HRM tiêu thụ ủy quyền (5.5.7) | Màn hình danh sách chờ duyệt HRM (Tiêu thụ on-behalf & áp chính sách chặn module lương) |
| Hàng đợi email trung tâm (5.5.9) | Màn hình theo dõi hàng đợi gửi tin EAP (Central Queue & Delivery tracking) |
| Đồng bộ user và SSO (5.5.2) · In-app notification và file trung tâm (5.5.10) | Hệ thống nền — không có màn hình riêng (Chạy worker đồng bộ SSO & dịch vụ API tùy chọn) |
<!-- DOCX_P0530 -->
→ 4 nhóm màn hình tổng cộng (EAP Admin portal 1 · HRM tiêu thụ và đối soát 1 · Đăng ký ủy quyền 1 · Theo dõi hàng đợi 1) và các worker nền đồng bộ và callback.
<!-- DOCX_P0531 -->
### Đồng bộ OU
<!-- DOCX_P0532 -->
Giải thích: Use case này phục vụ EAP Admin và HRM trong việc giữ cơ cấu tổ chức đồng nhất giữa hai hệ thống. OU được định nghĩa một lần trên EAP theo đúng org chart công ty, rồi đẩy tự động định kỳ và đẩy tay khi cần cho HRM tiêu thụ resolve chuỗi duyệt. Mỗi nhân viên thuộc một hoặc nhiều departments nhưng có đúng một primary department để HRM xác định Primary OU.
<!-- DOCX_P0533 -->
Mô tả
<!-- DOCX_P0534 -->
Actor: EAP Admin, HRM System
<!-- DOCX_P0535 -->
Trigger: Lịch đồng bộ tự động tới kỳ, hoặc EAP Admin bấm manual push sau khi đổi org chart.
<!-- DOCX_P0536 -->
Điều kiện trước: HRM đã đăng ký OU synchronization callback. Org chart có root Management, departments nằm dưới Management, group thuộc một department.
<!-- DOCX_P0537 -->
Luồng chính:
<!-- DOCX_P0538 -->
EAP Admin khai báo departments và groups theo org chart, mỗi department có manager và có thể có nhiều deputy, mỗi group có một leader.
<!-- DOCX_P0539 -->
EAP Admin gán primary department cho nhân viên thuộc nhiều departments.
<!-- DOCX_P0540 -->
Tới kỳ đồng bộ tự động, EAP gửi OU information cho mọi registered application qua API callback.
<!-- DOCX_P0541 -->
Khi cần gấp, EAP Admin bấm manual push để đẩy ngay thay đổi OU cho HRM.
<!-- DOCX_P0542 -->
HRM nhận và lưu OU reference và version, dùng resolve Primary OU tại Submit mà không sở hữu bảng OU.
<!-- DOCX_P0543 -->
Mọi thao tác quản trị OU được log actor và thời điểm để đối soát.
<!-- DOCX_P0544 -->
Điều kiện sau: HRM có OU reference mới nhất kèm version, route mới resolve theo org chart mới, route đang chạy giữ snapshot cũ.
<!-- DOCX_P0545 -->
Ngoại lệ: Callback thất bại thì retry theo lịch và ops xử lý thủ công. OU thiếu manager thì HRM báo warning staffing như Mục 2.3.
<!-- DOCX_P0546 -->
Fields — Đồng bộ OU:
<!-- DOCX_TABLE_031 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | OU code | Chuỗi mã duy nhất | Có | Mã OU theo org chart |
| 2 | OU type | Enum Department và Group | Có | Department hoặc Group thuộc Department |
| 3 | Parent OU | Reference | Có | Department cha của Group, Management là root của Departments |
| 4 | Manager | Reference user | Có | General Manager với Management, Line Manager với Department thường |
| 5 | Deputy managers | Danh sách reference | Không | Không hoặc nhiều deputy managers |
| 6 | Group leader | Reference user | Theo cấu hình | Bắt buộc với Group, một leader |
| 7 | Primary department flag | Boolean | Tự động | Đúng với primary department của nhân viên đa departments |
| 8 | Sync mode | Enum auto và manual push | Tự động | Đồng bộ tự động định kỳ hay admin đẩy tay |
| 9 | Source version | Số và datetime | Tự động | Version OU tại EAP để HRM đối chiếu |
| 10 | Callback status | Enum | Tự động | Trạng thái HRM đã nhận và áp dụng |
| 11 | Actor và time log | Reference và datetime | Tự động | Ai thay đổi OU khi nào trên EAP |
| 12 | Staffing warning | Hiển thị | Hiển thị | Cảnh báo Head và Deputy staffing chưa đủ |
<!-- DOCX_P0547 -->
Workflow: Không cần duyệt — đồng bộ nền theo lịch và manual push, HRM áp dụng ngay kèm version.
<!-- DOCX_P0548 -->
Ràng buộc chính: OU định nghĩa theo đúng org chart công ty, mỗi nhân viên có đúng một primary department, HRM không sở hữu bảng OU mà chỉ reference và snapshot.
<!-- DOCX_P0549 -->
Ghi chú: Cần khách hàng xác nhận tần suất sync và HRM có được cache OU hay phải gọi callback realtime khi resolve route.
<!-- DOCX_P0550 -->
### Đồng bộ user và SSO
<!-- DOCX_P0551 -->
Giải thích: Use case này phục vụ mọi nhân viên khi đăng nhập một lần và dùng mọi ứng dụng, đồng thời giữ danh sách user đồng nhất. EAP đồng bộ user hàng ngày từ Local và Azure AD, đẩy cho các ứng dụng được phân quyền, cung cấp SSO xuyên hệ thống. Session đăng nhập được kiểm tra lại định kỳ và không vượt quá user và delegation validity period.
<!-- DOCX_P0552 -->
Mô tả
<!-- DOCX_P0553 -->
Actor: Nhân viên, EAP Admin, HRM System
<!-- DOCX_P0554 -->
Trigger: Lịch đồng bộ user hàng ngày tới kỳ, hoặc user đăng nhập SSO, hoặc session tới kỳ re-check.
<!-- DOCX_P0555 -->
Điều kiện trước: HRM đã đăng ký user synchronization callback và authentication API. User thuộc phạm vi phân quyền ứng dụng.
<!-- DOCX_P0556 -->
Luồng chính:
<!-- DOCX_P0557 -->
EAP đồng bộ và quản lý users từ Local và Azure AD hàng ngày để phản ánh thay đổi mới.
<!-- DOCX_P0558 -->
EAP đẩy synchronized users cho các authorized registered applications qua callback tự động và manual push.
<!-- DOCX_P0559 -->
User đăng nhập một lần qua centralized authentication và dùng SSO xuyên hệ thống.
<!-- DOCX_P0560 -->
Trong phiên đăng nhập và gia hạn session, EAP cung cấp delegation information cho ứng dụng.
<!-- DOCX_P0561 -->
Session được re-check định kỳ và không vượt quá user và delegation validity period.
<!-- DOCX_P0562 -->
Mọi action đồng bộ và đăng nhập được log actor và thời điểm.
<!-- DOCX_P0563 -->
Điều kiện sau: HRM có user info mới nhất gồm departments và job titles và role trong org chart, session hợp lệ theo validity.
<!-- DOCX_P0564 -->
Ngoại lệ: User hết validity thì session bị thu hồi và yêu cầu đăng nhập lại. Callback user thất bại thì retry và manual push lại.
<!-- DOCX_P0565 -->
Fields — Đồng bộ user và SSO:
<!-- DOCX_TABLE_032 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | User ID | Chuỗi duy nhất | Tự động | Định danh user tập trung trên EAP |
| 2 | Source directory | Enum Local và Azure AD | Tự động | Nguồn đồng bộ user |
| 3 | Departments | Danh sách reference | Tự động | Các departments user thuộc về kèm primary flag |
| 4 | Job titles và role | Chuỗi và Enum | Tự động | Chức danh và role trong org chart |
| 5 | Authorized applications | Danh sách reference | Tự động | Các ứng dụng user được phân quyền |
| 6 | SSO token | Chuỗi bảo mật | Tự động | Token SSO xuyên hệ thống |
| 7 | Session validity | Datetime | Tự động | Hạn session không vượt user và delegation validity |
| 8 | Delegation info | Cấu trúc | Tự động | Thông tin ủy quyền kèm trong auth và session renew |
| 9 | Sync mode | Enum auto và manual push | Tự động | Đồng bộ tự động hàng ngày hay đẩy tay |
| 10 | Sync status | Enum | Tự động | Trạng thái đồng bộ tới từng ứng dụng |
| 11 | Actor và time log | Reference và datetime | Tự động | Ai đồng bộ và cấp quyền khi nào |
| 12 | Re-check interval | Số phút | Theo cấu hình | Chu kỳ kiểm tra lại session |
<!-- DOCX_P0566 -->
Workflow: Không cần duyệt — đồng bộ và SSO chạy nền, session re-check tự động theo chu kỳ.
<!-- DOCX_P0567 -->
Ràng buộc chính: Đồng bộ hàng ngày từ Local và Azure AD, SSO tập trung xuyên hệ thống, session không vượt quá validity của user và delegation.
<!-- DOCX_P0568 -->
Ghi chú: Cần khách hàng xác nhận chu kỳ re-check session và HRM có cache delegation info hay gọi lại EAP mỗi lần duyệt.
<!-- DOCX_P0569 -->
### Trash và soft-delete callback và restore
<!-- DOCX_P0570 -->
Giải thích: Use case này phục vụ EAP Admin và HRM khi nhân sự rời tổ chức hoặc quay lại. User bị xóa khỏi AD được đưa vào Trash Bin tự động và EAP gọi callback để các ứng dụng soft-delete tương ứng, giữ đồng bộ thuộc tính mới nếu có. Restore user trên EAP sẽ gọi callback restore ở các ứng dụng, với tùy chọn giữ hoặc không giữ role và permission cũ. External users không thuộc tổ chức được tạo và quản lý riêng theo từng ứng dụng.
<!-- DOCX_P0571 -->
Mô tả
<!-- DOCX_P0572 -->
Actor: EAP Admin, HRM System
<!-- DOCX_P0573 -->
Trigger: User bị xóa khỏi AD, hoặc Admin restore user trong Trash Bin, hoặc cần tạo external user.
<!-- DOCX_P0574 -->
Điều kiện trước: HRM đã đăng ký user deleting và restoring callback kèm tùy chọn giữ role. Trash Bin còn giữ bản ghi user.
<!-- DOCX_P0575 -->
Luồng chính:
<!-- DOCX_P0576 -->
EAP phát hiện deleted users từ AD và đưa vào Trash Bin tự động.
<!-- DOCX_P0577 -->
EAP trigger callback để soft-delete users trong các related applications.
<!-- DOCX_P0578 -->
Users trong Trash Bin không còn liên quan applications nhưng vẫn sync với AD để cập nhật thuộc tính mới.
<!-- DOCX_P0579 -->
Khi cần, EAP Admin restore deleted user và trigger callback restore ở các ứng dụng.
<!-- DOCX_P0580 -->
Khi restore, áp dụng tùy chọn giữ hoặc không giữ previous role và permission theo cấu hình callback.
<!-- DOCX_P0581 -->
EAP Admin tạo và quản lý external users không thuộc tổ chức cho từng ứng dụng cụ thể.
<!-- DOCX_P0582 -->
Điều kiện sau: HRM soft-delete hoặc restore đúng user kèm audit, external user chỉ truy cập đúng ứng dụng được gán.
<!-- DOCX_P0583 -->
Ngoại lệ: Restore user đã bị thay thế position thì báo conflict để Admin xử lý. Callback restore thất bại thì retry và giữ trạng thái chờ.
<!-- DOCX_P0584 -->
Fields — Trash và restore:
<!-- DOCX_TABLE_033 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | User ref | Reference | Tự động | User bị xóa hoặc restore |
| 2 | Trash status | Enum | Tự động | Trạng thái trong Trash Bin |
| 3 | Delete source | Enum AD và manual | Tự động | Nguồn xóa user |
| 4 | Soft-delete callback | Reference | Tự động | Callback tới từng related application |
| 5 | Keep role option | Boolean | Theo cấu hình | Giữ hay không giữ previous role và permission khi restore |
| 6 | Restored roles | Danh sách | Tự động | Roles được phục hồi nếu chọn giữ |
| 7 | External user flag | Boolean | Tự động | Đánh dấu user ngoài tổ chức |
| 8 | Application scope | Danh sách reference | Theo cấu hình | Ứng dụng external user được truy cập |
| 9 | Synced properties | Danh sách | Tự động | Thuộc tính mới vẫn sync khi user trong Trash |
| 10 | Restore by và at | Reference và datetime | Tự động | Ai restore khi nào |
| 11 | Callback status | Enum | Tự động | Trạng thái xử lý callback từng ứng dụng |
| 12 | Actor và time log | Reference và datetime | Tự động | Log mọi thao tác xóa và restore |
<!-- DOCX_P0585 -->
Workflow: Không cần duyệt — xóa và restore là thao tác EAP Admin có audit, callbacks chạy nền tới từng ứng dụng.
<!-- DOCX_P0586 -->
Ràng buộc chính: Xóa AD thì Trash tự động và soft-delete ở apps, Trash vẫn sync thuộc tính, restore có tùy chọn giữ role, external user quản lý riêng theo app.
<!-- DOCX_P0587 -->
Ghi chú: Cần khách hàng xác nhận HRM áp dụng tùy chọn giữ role khi restore và thời gian giữ user trong Trash trước khi xóa hẳn.
<!-- DOCX_P0588 -->
### Clone quyền và thay thế user
<!-- DOCX_P0589 -->
Giải thích: Use case này phục vụ EAP Admin khi nhân sự mới vào thay vị trí cũ hoặc cần cấp quyền nhanh theo mẫu. Admin clone Role và Authorized Access từ user này sang user khác, các ứng dụng liên quan cũng clone role và permission tương ứng. Khi thay thế, user mới nhận toàn bộ roles và permissions và thay luôn position trong org chart của người bị thay, người bị thay bị disable. Mọi action đều log actor và time.
<!-- DOCX_P0590 -->
Mô tả
<!-- DOCX_P0591 -->
Actor: EAP Admin, HRM System
<!-- DOCX_P0592 -->
Trigger: Nhân sự mới cần quyền giống mẫu, hoặc nhân sự thay thế vị trí người nghỉ.
<!-- DOCX_P0593 -->
Điều kiện trước: User nguồn và user đích tồn tại trên EAP. HRM đã đăng ký user role clone và user replacement callback.
<!-- DOCX_P0594 -->
Luồng chính:
<!-- DOCX_P0595 -->
EAP Admin chọn user nguồn và user đích để clone Role và Authorized Access.
<!-- DOCX_P0596 -->
EAP trigger các related applications clone role và permission tương ứng cho cloned user.
<!-- DOCX_P0597 -->
Cloned user có exact Role và Authorized Access như original user.
<!-- DOCX_P0598 -->
Khi thay thế, EAP Admin chỉ định new user thay replaced user.
<!-- DOCX_P0599 -->
New user nhận toàn bộ roles và permissions và replace position trong org chart của replaced user.
<!-- DOCX_P0600 -->
Replaced user bị disable, replacement được trigger đồng thời ở các related applications.
<!-- DOCX_P0601 -->
Điều kiện sau: User đích có đúng quyền như nguồn, user thay thế ngồi đúng position org chart, mọi action log đầy đủ.
<!-- DOCX_P0602 -->
Ngoại lệ: Clone sang user chưa có application access thì báo thiếu phân quyền app. Thay thế position đang có delegation active thì báo conflict để xác nhận lại delegate.
<!-- DOCX_P0603 -->
Fields — Clone và thay thế:
<!-- DOCX_TABLE_034 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Source user | Reference | Có | User nguồn để clone hoặc bị thay thế |
| 2 | Target user | Reference | Có | User đích nhận quyền hoặc thay thế |
| 3 | Cloned roles | Danh sách | Tự động | Roles sao chép y nguyên từ nguồn |
| 4 | Cloned access | Danh sách | Tự động | Authorized Access sao chép y nguyên |
| 5 | Org position | Reference | Tự động | Position trong org chart được chuyển khi replace |
| 6 | Disabled flag | Boolean | Tự động | Replaced user bị disable |
| 7 | Clone callback | Reference | Tự động | Callback clone tới từng related application |
| 8 | Replace callback | Reference | Tự động | Callback thay thế tới từng related application |
| 9 | Effective date | Date | Có | Ngày hiệu lực clone và thay thế |
| 10 | Conflict warnings | Danh sách | Hiển thị | Cảnh báo delegation hoặc route đang chạy của người bị thay |
| 11 | Actor và time log | Reference và datetime | Tự động | Ai clone và thay thế khi nào |
| 12 | Audit trail | Reference | Tự động | Chuỗi audit clone và replace để truy vết |
<!-- DOCX_P0604 -->
Workflow: Không cần duyệt — là thao tác EAP Admin có audit, callbacks clone và replace chạy nền.
<!-- DOCX_P0605 -->
Ràng buộc chính: Clone cho exact role và access như nguồn, replace chuyển cả position org chart và disable người cũ, mọi action log actor và time.
<!-- DOCX_P0606 -->
Ghi chú: Cần khách hàng xác nhận HRM có tự động gán lại route đang chạy của người bị thay hay giữ snapshot cũ và xử lý thủ công.
<!-- DOCX_P0607 -->
### Nhóm người dùng và phân quyền theo app và mass assignment
<!-- DOCX_P0608 -->
Giải thích: Use case này phục vụ EAP Admin trong việc gom users tương đồng thành nhóm không phụ thuộc org chart và phân quyền truy cập ứng dụng theo nhóm. Gán user vào group thì tự động cấp mọi access của group, xóa khỏi group thì thu hồi tương ứng. Phân quyền thực hiện per User và per User Group và per Application, hỗ trợ mass assignment nhiều users cho một app hoặc nhiều apps cho một user và group cùng lúc.
<!-- DOCX_P0609 -->
Mô tả
<!-- DOCX_P0610 -->
Actor: EAP Admin
<!-- DOCX_P0611 -->
Trigger: Cần lập nhóm users tương đồng, hoặc cấp và thu hồi quyền truy cập ứng dụng.
<!-- DOCX_P0612 -->
Điều kiện trước: Users tồn tại trên EAP. Applications đã đăng ký với API entry point.
<!-- DOCX_P0613 -->
Luồng chính:
<!-- DOCX_P0614 -->
EAP Admin tạo User Group gom similar users không phụ thuộc org chart, ví dụ nhóm external truy cập một app.
<!-- DOCX_P0615 -->
EAP Admin quản lý User Groups và members của từng nhóm.
<!-- DOCX_P0616 -->
EAP Admin authorize access tới certain registered applications cho user groups.
<!-- DOCX_P0617 -->
Gán user vào group thì tự động authorize mọi access của group cho user đó.
<!-- DOCX_P0618 -->
Xóa user khỏi group thì thu hồi mọi authorized access của group khỏi user đó.
<!-- DOCX_P0619 -->
Thực hiện mass assignment nhiều users cho một application hoặc nhiều applications cho một user và group cùng lúc.
<!-- DOCX_P0620 -->
Điều kiện sau: Members có đúng access theo group, thu hồi sạch khi rời nhóm, mass assignment có log đầy đủ.
<!-- DOCX_P0621 -->
Ngoại lệ: Gán app chưa đăng ký thì bị chặn. Mass assignment lỗi một phần thì báo chi tiết từng dòng và rollback phần lỗi.
<!-- DOCX_P0622 -->
Fields — Nhóm và phân quyền:
<!-- DOCX_TABLE_035 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Group code | Chuỗi mã duy nhất | Có | Mã nhóm users tương đồng |
| 2 | Group name | Chuỗi 255 ký tự | Có | Tên hiển thị nhóm |
| 3 | Members | Danh sách reference | Có | Users thuộc nhóm |
| 4 | Authorized applications | Danh sách reference | Có | Ứng dụng nhóm được truy cập |
| 5 | Per-user overrides | Danh sách | Không | Ngoại lệ quyền riêng ngoài group |
| 6 | Mass assignment batch | Reference batch | Theo cấu hình | Lô gán hàng loạt nhiều users và apps |
| 7 | Grant timestamp | Datetime | Tự động | Thời điểm cấp access khi join group |
| 8 | Revoke timestamp | Datetime | Tự động | Thời điểm thu hồi khi rời group |
| 9 | Group audit | Reference | Tự động | Lịch sử tạo và sửa nhóm và members |
| 10 | Access matrix view | Hiển thị | Hiển thị | Ma trận user và group và application |
| 11 | Partial failure log | Text | Hiển thị | Chi tiết lỗi từng dòng khi mass assign |
| 12 | Actor và time log | Reference và datetime | Tự động | Ai cấp và thu hồi khi nào |
<!-- DOCX_P0623 -->
Workflow: Không cần duyệt — quản trị group và phân quyền có audit, grant và revoke hiệu lực ngay.
<!-- DOCX_P0624 -->
Ràng buộc chính: Group không phụ thuộc org chart, join thì auto grant toàn bộ access group, rời thì revoke toàn bộ, hỗ trợ mass assignment per User và per Group và per Application.
<!-- DOCX_P0625 -->
Ghi chú: Cần khách hàng xác nhận HRM dùng groups nào cho HR và FIN verification và nhóm external nào được truy cập HRM.
<!-- DOCX_P0626 -->
### Đăng ký ủy quyền EAP
<!-- DOCX_P0627 -->
Giải thích: Use case này phục vụ managers khi vắng mặt và cần người khác hành động thay trong các ứng dụng đăng ký. Người dùng chọn delegated users tập trung trên EAP, khai báo nhiều delegation days kèm nửa ngày, mỗi ngày một delegated user. Các related applications được notify và gọi để xử lý theo cách riêng. Người dùng quyết định gửi Delegation Notification Email cho toàn bộ hoặc một user cụ thể.
<!-- DOCX_P0628 -->
Mô tả
<!-- DOCX_P0629 -->
Actor: Manager (delegator), Delegated user, EAP Admin
<!-- DOCX_P0630 -->
Trigger: Manager sắp vắng mặt và cần ủy quyền xử lý công việc.
<!-- DOCX_P0631 -->
Điều kiện trước: Delegator và delegate là active users. Các ứng dụng liên quan đã đăng ký nhận delegation notification.
<!-- DOCX_P0632 -->
Luồng chính:
<!-- DOCX_P0633 -->
Manager mở delegation application trên EAP portal và chọn thời gian vắng mặt.
<!-- DOCX_P0634 -->
Manager khai báo multiple delegation days kèm half day cho từng ngày.
<!-- DOCX_P0635 -->
Mỗi ngày chỉ định đúng một delegated user.
<!-- DOCX_P0636 -->
EAP notify và gọi các related applications để xử lý appropriate actions theo cách riêng của từng app.
<!-- DOCX_P0637 -->
Manager quyết định gửi Delegation Notification Email cho all users hoặc một specific user.
<!-- DOCX_P0638 -->
EAP lưu delegation kèm validity để session và auth cung cấp cho các ứng dụng.
<!-- DOCX_P0639 -->
Điều kiện sau: Delegate hành động thay trong validity, hết hạn thì quyền tự thu hồi, email thông báo đã gửi theo lựa chọn.
<!-- DOCX_P0640 -->
Ngoại lệ: Hai delegation overlapping cùng ngày thì báo conflict và yêu cầu chọn một. Thu hồi trước hạn thì notify lại các ứng dụng ngay.
<!-- DOCX_P0641 -->
Fields — Đăng ký ủy quyền:
<!-- DOCX_TABLE_036 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Delegator | Reference | Có | User ủy quyền, chủ yếu là managers |
| 2 | Delegation days | Danh sách Date | Có | Các ngày ủy quyền, hỗ trợ half day |
| 3 | Delegate per day | Reference | Có | Một delegated user cho mỗi ngày |
| 4 | Scope applications | Danh sách reference | Có | Các registered applications áp dụng |
| 5 | Validity period | Datetime range | Tự động | Hiệu lực theo ngày và nửa ngày đã khai |
| 6 | Notification email option | Enum all và specific và none | Không | Gửi cho toàn bộ hay một user hay không gửi |
| 7 | Notify status | Enum | Tự động | Trạng thái đã notify từng application |
| 8 | Revocation flag | Boolean | Theo cấu hình | Thu hồi trước hạn kèm thời điểm |
| 9 | Conflict warnings | Danh sách | Hiển thị | Cảnh báo overlapping delegation cùng ngày |
| 10 | Delegation ID | Chuỗi duy nhất | Tự động | Mã ủy quyền để truy vết |
| 11 | Created by và at | Reference và datetime | Tự động | Ai đăng ký khi nào |
| 12 | Actor và time log | Reference và datetime | Tự động | Log mọi thay đổi delegation |
<!-- DOCX_P0642 -->
Workflow: Không cần duyệt — đăng ký ủy quyền hiệu lực ngay theo ngày khai, thu hồi notify lại các ứng dụng.
<!-- DOCX_P0643 -->
Ràng buộc chính: Ủy quyền tập trung trên EAP, nhiều ngày kèm nửa ngày, mỗi ngày một delegate, apps được notify xử lý riêng, email thông báo tùy chọn.
<!-- DOCX_P0644 -->
Ghi chú: Cần khách hàng xác nhận nửa ngày tính theo buổi sáng chiều chuẩn công ty và overlapping delegation có cho phép delegate dây chuyền hay không.
<!-- DOCX_P0645 -->
### HRM tiêu thụ ủy quyền
<!-- DOCX_P0646 -->
Giải thích: Use case này phục vụ HRM khi delegate đăng nhập và xử lý đơn thay manager. Delegation Information được cung cấp trong quá trình authentication, nhưng quyền truy cập chức năng do từng registered application quyết định theo policy riêng. HRM cho phép delegated user phê duyệt Leave và OT nhưng chặn truy cập salary và allowance, ví dụ người được Administration Manager ủy quyền chỉ duyệt đơn chứ không xem được lương.
<!-- DOCX_P0647 -->
Mô tả
<!-- DOCX_P0648 -->
Actor: Delegated user, HRM System
<!-- DOCX_P0649 -->
Trigger: Delegated user đăng nhập và mở đơn thuộc phạm vi ủy quyền.
<!-- DOCX_P0650 -->
Điều kiện trước: Delegation còn validity trên EAP. HRM đã cấu hình policy tiêu thụ theo module.
<!-- DOCX_P0651 -->
• Luồng chính:
<!-- DOCX_P0652 -->
Delegate đăng nhập, HRM nhận delegation info qua user authentication và session renew từ EAP.
<!-- DOCX_P0653 -->
HRM kiểm tra delegation validity và policy module của chức năng được yêu cầu.
<!-- DOCX_P0654 -->
Với Leave và OT applications, HRM cho phép delegated user approve thay delegator.
<!-- DOCX_P0655 -->
Với salary và allowance information, HRM chặn truy cập của delegate theo application rules.
<!-- DOCX_P0656 -->
Mọi action của delegate được log là user B on behalf of user A kèm thời điểm.
<!-- DOCX_P0657 -->
Hết validity thì HRM thu hồi quyền delegate ngay cả khi session chưa hết.
<!-- DOCX_P0658 -->
Điều kiện sau: Đơn được duyệt hợp lệ bởi delegate, lương và phụ cấp không bị lộ, audit ghi rõ thay mặt.
<!-- DOCX_P0659 -->
Ngoại lệ: Delegate mở chức năng bị chặn thì từ chối kèm thông báo policy. Delegation bị thu hồi giữa chừng thì session re-check thu hồi quyền ngay.
<!-- DOCX_P0660 -->
Fields — Tiêu thụ ủy quyền tại HRM:
<!-- DOCX_TABLE_037 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Delegator ref | Reference | Tự động | User A được thay mặt |
| 2 | Delegate ref | Reference | Tự động | User B hành động thay |
| 3 | Validity | Datetime range | Tự động | Hiệu lực từ EAP feed |
| 4 | Allowed modules | Danh sách | Theo cấu hình | Modules cho phép delegate, ví dụ Leave và OT |
| 5 | Blocked modules | Danh sách | Theo cấu hình | Modules chặn tuyệt đối, ví dụ salary và allowance |
| 6 | On-behalf log | Text cấu trúc | Tự động | Dòng log B thay mặt A kèm action và time |
| 7 | Approval evidence | Reference | Tự động | Evidence duyệt của delegate trên timeline |
| 8 | Policy version | Reference | Tự động | Version policy tiêu thụ tại thời điểm duyệt |
| 9 | Session re-check | Datetime | Tự động | Lần kiểm tra session và delegation gần nhất |
| 10 | Denied attempts | Danh sách | Tự động | Các lần delegate mở chức năng bị chặn |
| 11 | Revocation sync | Enum | Tự động | Trạng thái đồng bộ thu hồi từ EAP |
| 12 | Actor và time log | Reference và datetime | Tự động | Log đầy đủ actor và thời điểm |
<!-- DOCX_P0661 -->
Workflow: Chạy theo chuỗi duyệt của đơn như approver thường, nhưng gắn cờ delegate và chặn theo policy module.
<!-- DOCX_P0662 -->
Ràng buộc chính: Delegation info lấy từ EAP auth và session, HRM quyết định quyền theo policy riêng, Leave và OT được duyệt còn salary và allowance bị chặn, log thay mặt đầy đủ.
<!-- DOCX_P0663 -->
Ghi chú: Cần khách hàng xác nhận đầy đủ ma trận cho phép và chặn theo từng module HRM và chữ ký delegate hiển thị thế nào trên đơn và PDF.
<!-- DOCX_P0664 -->
### Đăng ký ứng dụng và callbacks
<!-- DOCX_P0665 -->
Giải thích: Use case này phục vụ EAP Admin khi đưa ứng dụng mới vào nền tảng tập trung. Mỗi ứng dụng đăng ký tên và icon đa kích thước và các callbacks đồng bộ OU và xóa và restore và clone và thay thế và API entry point. EAP cung cấp API entry point cho user authentication và user delegation, liệt kê registered applications trên portal. Ứng dụng độc lập không đăng ký được vẫn được thêm link truy cập tập trung.
<!-- DOCX_P0666 -->
Mô tả
<!-- DOCX_P0667 -->
Actor: EAP Admin, HRM System
<!-- DOCX_P0668 -->
Trigger: Có ứng dụng mới cần tham gia nền tảng hoặc cập nhật callback.
<!-- DOCX_P0669 -->
Điều kiện trước: Ứng dụng có API entry point sẵn sàng nhận callbacks. Icon và thông tin cơ bản đã chuẩn bị.
<!-- DOCX_P0670 -->
Luồng chính:
<!-- DOCX_P0671 -->
EAP Admin đăng ký application name và icon nhiều size Medium và Small.
<!-- DOCX_P0672 -->
EAP Admin cấu hình OU và Assigned Users synchronization callback cho ứng dụng.
<!-- DOCX_P0673 -->
EAP Admin cấu hình user deleting và restoring callback kèm option giữ previous role và permission.
<!-- DOCX_P0674 -->
EAP Admin cấu hình user role clone và user replacement callback.
<!-- DOCX_P0675 -->
EAP Admin khai báo API entry point cho user authentication và user delegation.
<!-- DOCX_P0676 -->
EAP liệt kê registered applications trên portal, ứng dụng độc lập được thêm access link tập trung.
<!-- DOCX_P0677 -->
Điều kiện sau: Ứng dụng nhận đủ callbacks sync và delete và restore và clone và replace, xuất hiện trên portal.
<!-- DOCX_P0678 -->
Ngoại lệ: Callback URL không reachable thì báo lỗi kiểm tra kết nối. Trùng application name thì yêu cầu đổi tên.
<!-- DOCX_P0679 -->
Fields — Đăng ký ứng dụng:
<!-- DOCX_TABLE_038 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Application name | Chuỗi 255 ký tự | Có | Tên ứng dụng đăng ký |
| 2 | Icon Medium và Small | Files ảnh | Có | Icon đa kích thước hiển thị portal |
| 3 | OU sync callback | URL và secret | Có | Callback nhận OU và assigned users |
| 4 | Delete và restore callback | URL và secret | Có | Callback xóa và restore kèm keep role option |
| 5 | Clone và replace callback | URL và secret | Có | Callback clone role và thay thế user |
| 6 | API entry point | URL | Có | Điểm vào API authentication và delegation |
| 7 | Portal visibility | Boolean | Theo cấu hình | Hiển thị trên Application Platform portal |
| 8 | Stand-alone link | URL | Theo cấu hình | Link tập trung cho app không đăng ký được |
| 9 | Callback version | Số | Tự động | Version cấu hình callback |
| 10 | Health check status | Enum | Tự động | Trạng thái kết nối callbacks |
| 11 | Registered by và at | Reference và datetime | Tự động | Ai đăng ký khi nào |
| 12 | Actor và time log | Reference và datetime | Tự động | Log mọi thay đổi đăng ký |
<!-- DOCX_P0680 -->
Workflow: Không cần duyệt — đăng ký ứng dụng hiệu lực ngay sau khi callbacks kiểm tra kết nối thành công.
<!-- DOCX_P0681 -->
Ràng buộc chính: Đăng ký đủ tên và icon và 4 nhóm callbacks và API entry point, portal liệt kê apps đăng ký, stand-alone apps có access link tập trung.
<!-- DOCX_P0682 -->
Ghi chú: Cần khách hàng xác nhận HRM đăng ký đủ 4 nhóm callbacks ngay giai đoạn hiện tại và tiêu chuẩn bảo mật callback là gì.
<!-- DOCX_P0683 -->
### Hàng đợi email trung tâm
<!-- DOCX_P0684 -->
Giải thích: Use case này phục vụ EAP Admin và các ứng dụng đăng ký khi cần gửi email qua một đầu mối tập trung. Admin tạo set of email templates cho từng application, cung cấp API cho phép ứng dụng khác modify assigned email notifications, và API queue emails từ registered applications với assigned templates. HRM gửi email duyệt và payslip qua hàng đợi này thay vì provider rời rạc.
<!-- DOCX_P0685 -->
Mô tả
<!-- DOCX_P0686 -->
Actor: EAP Admin, HRM System
<!-- DOCX_P0687 -->
Trigger: Ứng dụng cần gửi email theo template đã gán, hoặc Admin cần sửa template set.
<!-- DOCX_P0688 -->
Điều kiện trước: Ứng dụng đã đăng ký và được gán template set. Template set có version và effective date.
<!-- DOCX_P0689 -->
Luồng chính:
<!-- DOCX_P0690 -->
EAP Admin tạo set of email templates cho từng application cụ thể.
<!-- DOCX_P0691 -->
Ứng dụng gọi API modify assigned email notifications khi cần điều chỉnh nội dung được phép.
<!-- DOCX_P0692 -->
Ứng dụng gọi API queue emails với assigned templates cho từng sự kiện.
<!-- DOCX_P0693 -->
EAP xếp hàng đợi trung tâm và gửi dần theo lô có dedupe và retry như nguyên tắc M01.02.
<!-- DOCX_P0694 -->
HRM tra cứu trạng thái gửi qua delivery tracking dùng chung của M01.02.
<!-- DOCX_P0695 -->
Template set versioning giữ bản cũ cho thư đã gửi để đối chiếu.
<!-- DOCX_P0696 -->
Điều kiện sau: Mỗi recipient nhận đúng một email theo template đã gán, hàng đợi có checkpoint và dead-letter.
<!-- DOCX_P0697 -->
Ngoại lệ: Queue khi thiếu template thì suppress kèm ops alert như M01.02. API gọi sai assigned template thì từ chối kèm mã lỗi.
<!-- DOCX_P0698 -->
Fields — Hàng đợi email trung tâm:
<!-- DOCX_TABLE_039 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Application ref | Reference | Có | Ứng dụng gửi email |
| 2 | Template set | Reference versioned | Có | Set templates gán cho application |
| 3 | Queue API key | Chuỗi bảo mật | Tự động | Key gọi queue API ngoài source |
| 4 | Modify API scope | Danh sách | Theo cấu hình | Phạm vi được modify notifications |
| 5 | Queued event | Reference | Tự động | Sự kiện nguồn từ ứng dụng |
| 6 | Assigned template | Reference | Tự động | Template đã gán cho event |
| 7 | Queue position | Số | Tự động | Vị trí trong hàng đợi trung tâm |
| 8 | Delivery status | Enum | Tự động | Trạng thái gửi từng recipient |
| 9 | Retry và dead-letter | Cấu trúc | Tự động | Thử lại và hộp lỗi cuối |
| 10 | Template version | Reference | Tự động | Version template tại lúc queue |
| 11 | Resend audit | Reference | Theo cấu hình | Ghi nhận gửi lại thủ công |
| 12 | Actor và time log | Reference và datetime | Tự động | Log mọi thao tác hàng đợi |
<!-- DOCX_P0699 -->
Workflow: Nền hàng đợi trung tâm — ứng dụng queue qua API, EAP worker gửi dần, thiếu template thì suppress và alert.
<!-- DOCX_P0700 -->
Ràng buộc chính: Template set theo application, API modify và queue riêng biệt, gửi theo lô chống trùng, giữ version template cho thư đã gửi.
<!-- DOCX_P0701 -->
Ghi chú: Cần khách hàng xác nhận HRM chuyển toàn bộ email M01.02 sang hàng đợi EAP hay chạy song song provider hiện tại trong giai đoạn chuyển tiếp.
<!-- DOCX_P0702 -->
### In-app notification và file trung tâm
<!-- DOCX_P0703 -->
Giải thích: Use case này gộp hai nhóm optional của EAP trong một mục duy nhất. In-app notification cho phép originating application gửi notification qua API về trung tâm EAP để alert user, nội dung tối thiểu gồm message và access link. File management cho phép quản lý upload và download file tập trung qua API giữa các ứng dụng và EAP, hỗ trợ application server file system và các dịch vụ như Google Drive và OneDrive và NAS và NetApp file server. Cả hai đều là OPTIONAL và chưa thuộc baseline trừ khi khách hàng chốt đưa vào scope.
<!-- DOCX_P0704 -->
Mô tả
<!-- DOCX_P0705 -->
Actor: HRM System, EAP Admin, Nhân viên
<!-- DOCX_P0706 -->
Trigger: Ứng dụng cần alert user trong app, hoặc cần upload và download file tập trung.
<!-- DOCX_P0707 -->
Điều kiện trước: Ứng dụng đã đăng ký in-app và file callbacks nếu dùng. Backend lưu trữ đã cấu hình nếu dùng file trung tâm.
<!-- DOCX_P0708 -->
Luồng chính:
<!-- DOCX_P0709 -->
Originating application gọi API gửi notification về trung tâm EAP kèm message và access link.
<!-- DOCX_P0710 -->
EAP phân phối alert tới user theo cấu hình notification của từng ứng dụng.
<!-- DOCX_P0711 -->
Ứng dụng gọi API upload file tập trung lên EAP thay vì storage riêng.
<!-- DOCX_P0712 -->
EAP lưu file lên backend đã cấu hình như server file system hay Drive hay NAS hay NetApp.
<!-- DOCX_P0713 -->
User tải file qua API download tập trung kèm phân quyền và audit.
<!-- DOCX_P0714 -->
HRM quyết định có hiển thị in-app alerts và dùng file trung tâm hay giữ attachment M01.02 hiện tại.
<!-- DOCX_P0715 -->
Điều kiện sau: Alerts tới đúng user kèm link, files up và download tập trung có audit, hoặc cả hai tắt nếu ngoài scope.
<!-- DOCX_P0716 -->
Ngoại lệ: Backend storage lỗi thì báo và giữ file tạm ở hàng đợi. Notification thiếu access link thì từ chối kèm mã lỗi.
<!-- DOCX_P0717 -->
Fields — In-app và file trung tâm:
<!-- DOCX_TABLE_040 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả |
| --- | --- | --- | --- | --- |
| 1 | Source application | Reference | Có | Ứng dụng nguồn gửi notification và file |
| 2 | Message | Text 1000 ký tự | Có | Nội dung alert tới user |
| 3 | Access link | URL | Có | Link truy cập kèm alert |
| 4 | Alert status | Enum | Tự động | Trạng thái đã alert hay chưa |
| 5 | File ref | Reference | Tự động | File upload và download tập trung |
| 6 | Storage backend | Enum filesystem và Drive và NAS và NetApp | Theo cấu hình | Nơi lưu file thực tế |
| 7 | Upload audit | Reference và datetime | Tự động | Ai upload khi nào từ app nào |
| 8 | Download audit | Reference và datetime | Tự động | Ai tải khi nào |
| 9 | Retention policy | Date và rule | Theo cấu hình | Hạn lưu file trung tâm |
| 10 | Actor và time log | Reference và datetime | Tự động | Log mọi thao tác alert và file |
<!-- DOCX_P0718 -->
Workflow: Nền optional — chỉ chạy khi khách hàng chốt scope, tắt mặc định không ảnh hưởng luồng chính.
<!-- DOCX_P0719 -->
Ràng buộc chính: Gộp hai nhóm optional trong một mục, notification tối thiểu message và access link, file hỗ trợ nhiều backends, cả hai tắt mặc định.
<!-- DOCX_P0720 -->
Ghi chú: Cần khách hàng xác nhận có đưa một hoặc cả hai vào scope giai đoạn hiện tại hay giữ ngoài baseline và HRM tiếp tục dùng attachment M01.02.
<!-- DOCX_P0721 -->
## Business Rules
<!-- DOCX_TABLE_041 -->
| Rule | Chi tiết |
| --- | --- |
| EAP nguồn sự thật | OU và user và membership hiệu lực do EAP quản, HRM chỉ reference và snapshot |
| Sync kép | Tự động định kỳ cộng admin manual push cho OU và user |
| Primary duy nhất | Mỗi nhân viên đa departments có đúng một primary department |
| Một delegate mỗi ngày | Mỗi ngày ủy quyền một delegated user, hỗ trợ nửa ngày |
| Log thay mặt | Mọi action của delegate log là user B on behalf of user A kèm actor và time |
| Policy theo module | HRM cho delegate duyệt Leave và OT, chặn salary và allowance |
| Session validity | Re-check định kỳ, không vượt user và delegation validity period |
| Trash tự động | Xóa AD thì vào Trash và soft-delete ở apps, vẫn sync thuộc tính mới |
| Restore có option | Restore giữ hoặc không giữ previous role và permission theo cấu hình |
| Clone exact | Cloned user có exact Role và Authorized Access như original user |
| Replace kèm position | New user nhận roles và replace position org chart, người cũ disable |
| Group auto grant revoke | Join group thì grant, rời group thì revoke toàn bộ access của group |
| Mass assignment log | Gán hàng loạt per User và per Group và per Application có log từng dòng |
| Template set theo app | Mỗi application có set email templates riêng và version |
| Chữ ký số | Mọi approval và review phải được chứng thực digital signature internal CA hoặc Government licensed CA, HRM lưu policy và evidence chờ M07 |
<!-- DOCX_P0722 -->
Ghi chú: Cần khách hàng xác nhận yêu cầu chữ ký số áp dụng ngay hay chờ M07 và CA nào được dùng.
<!-- DOCX_P0723 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_042 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| OU synced | HRM ops | EAP Admin |
| User synced | HRM ops | EAP Admin |
| User trashed | HRM ops và Admin | EAP Admin |
| User restored | HRM ops | EAP Admin và user được restore |
| Role cloned | Target user | EAP Admin và source user |
| User replaced | New user | EAP Admin và HR vận hành |
| Delegation registered | Delegate | Delegator và users theo tùy chọn email |
| Delegation revoked | Delegate | Delegator và HRM ops |
| Delegation consumed approved | RequestedFor và Coordinator | Mọi approver đã tham gia kèm dòng thay mặt |
<!-- DOCX_P0724 -->
Ghi chú: Cần khách hàng xác nhận danh sách To và CC cuối cùng cho từng sự kiện EAP và có gộp vào event-catalog M01.02 hay không.
<!-- DOCX_P0725 -->
## Báo cáo
<!-- DOCX_TABLE_043 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | OU sync log | EAP Admin và HRM ops | OU code, sync mode, source version, callback status |
| 2 | User sync log | EAP Admin và HRM ops | User ref, source directory, sync status, validity |
| 3 | Trash và restore audit | EAP Admin và HRM ops | User ref, trash status, keep role option, callback status |
| 4 | Clone và replace audit | EAP Admin và HR vận hành | Source và target user, cloned roles, position, actor và time |
| 5 | Delegation register | Manager và HRM ops | Delegator, delegate per day, validity, notify status |
| 6 | On-behalf approvals | HR và Admin | Delegate, delegator, module, approval evidence, denied attempts |
<!-- DOCX_P0726 -->
Ghi chú: Cần khách hàng xác nhận báo cáo nào HRM tự dựng và báo cáo nào đọc trực tiếp từ EAP portal.
<!-- DOCX_P0727 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_044 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | OU sync config | EAP Admin | Lịch auto sync, manual push, primary department rule |
| 2 | User sync và SSO config | EAP Admin | Nguồn Local và Azure AD, chu kỳ sync, session re-check interval |
| 3 | Callback registration | EAP Admin | OU sync, delete và restore, clone và replace callbacks kèm secrets |
| 4 | Group và access config | EAP Admin | User groups, authorize apps, mass assignment batches |
| 5 | Delegation policy | EAP Admin và HRM ops | Delegation days và half day, notify option, HRM allow và block matrix |
| 6 | Email template sets | EAP Admin | Set templates theo application, version và effective date |
| 7 | Optional features flag | EAP Admin | Bật tắt in-app notification và file management theo scope chốt |
<!-- DOCX_P0728 -->
Ghi chú: Cần khách hàng xác nhận ai được sửa delegation policy và ma trận allow và block của HRM.
<!-- DOCX_P0729 -->
## Phụ thuộc
<!-- DOCX_P0730 -->
M01.03 phụ thuộc nền tảng EAP cho OU và user và group và delegation và app registration và email queue, Local và Azure AD cho nguồn sync user, HRM modules M02 cho org chart nghiệp vụ đối chiếu và M04 cho sáu workflow tiêu thụ delegation và M05 cho payroll chặn delegate, M01.01 cho route snapshot dùng OU reference và M01.02 cho outbox và delivery tracking dùng chung với hàng đợi EAP, M07 cho CA provider chữ ký số. Các ứng dụng Task Management, Document Administration, Procurement, ICT Management là consumers tương lai của cùng callbacks và delegation feed, HRM là ứng dụng đăng ký đầu tiên triển khai tích hợp này.
<!-- DOCX_P0731 -->
Phụ thuộc EAP cho identity và delegation và email queue tập trung.
<!-- DOCX_P0732 -->
Phụ thuộc Local và Azure AD cho nguồn đồng bộ user hàng ngày.
<!-- DOCX_P0733 -->
Phụ thuộc M02 cho org chart nghiệp vụ đối chiếu với OU feed.
<!-- DOCX_P0734 -->
Phụ thuộc M04 cho sáu workflow Leave và OT và Travel và Training tiêu thụ delegation.
<!-- DOCX_P0735 -->
Phụ thuộc M05 cho payroll verify và chặn delegate truy cập lương.
<!-- DOCX_P0736 -->
Phụ thuộc M01.01 cho route snapshot và M01.02 cho outbox và delivery.
<!-- DOCX_P0737 -->
Phụ thuộc M07 cho CA provider chữ ký số.
<!-- DOCX_P0738 -->
Task Management là consumer tương lai của callbacks và delegation feed.
<!-- DOCX_P0739 -->
Document Administration là consumer tương lai của callbacks và delegation feed.
<!-- DOCX_P0740 -->
Procurement là consumer tương lai của callbacks và delegation feed.
<!-- DOCX_P0741 -->
ICT Management gồm ICT Change và ICT Request là consumer tương lai của callbacks và delegation feed.
<!-- DOCX_P0742 -->
Ghi chú: Cần khách hàng xác nhận thứ tự onboarding các ứng dụng sau HRM và HRM có phải triển khai trước làm mẫu hay không.
