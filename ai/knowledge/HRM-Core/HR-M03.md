---
id: "HR-M03"
title: "Module 03 - Quản lý Nghỉ phép và Phê duyệt (URD V2)"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# M03 URD V2 — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-M03-URD-V2`
- Origin: Project owner supplied detailed URD; customer/official sign-off cần xác nhận
- Source filename: `M03_URD_V2.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `44a2bcad9b902e69d23eb9d6fdf5d6a39f0dc93ffc5a5c6ac1cce8e2c4b6dd88`
- Top-level paragraphs: `891`
- Top-level tables: `62`
- Embedded media files: `3`
- Image references: `3`
- Customer-confirmation markers: `40`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v2/image1.png)
- [image2.png](assets-v2/image2.png)
- [image3.png](assets-v2/image3.png)

## Document blocks

<!-- DOCX_P0002 -->
HỆ THỐNG QUẢN LÝ NHÂN SỰ (HRM)
<!-- DOCX_P0003 -->
TÀI LIỆU ĐẶC TẢ YÊU CẦU NGƯỜI DÙNG
<!-- DOCX_P0004 -->
Module M03 — Tuyển dụng & Pre-employment
<!-- DOCX_P0005 -->
Sub-modules: M03.01 Requisition & Job Posting · M03.02 CV & Candidate · M03.03 Selection / Offer / Pre-employment
<!-- DOCX_TABLE_001 -->
| Dự án | Hệ thống Quản lý Nhân sự (HRM) |
| --- | --- |
| Module | M03 — Tuyển dụng & Pre-employment |
| Tài liệu | URD — Sub-modules M03.01 / M03.02 / M03.03 |
| Phiên bản | 1.0 (Draft) |
| Ngày | 2026-09-05 |
| Tác giả | BA |
| Trạng thái | Draft — các dòng ghi chú màu đỏ cần khách hàng xác nhận |
| Nguồn | HRM Requirements v4; phân tích team hr/docs/requirements/03-recruitment/; bộ câu hỏi M03 |
<!-- DOCX_P0007 -->
Bảo mật — chỉ phục vụ review nội bộ
<!-- DOCX_P0010 -->
Mục lục
<!-- DOCX_P0014 -->
# Giới thiệu
<!-- DOCX_P0015 -->
## Mục đích
<!-- DOCX_P0016 -->
Tài liệu này định nghĩa yêu cầu người dùng cho toàn bộ module M03 — Tuyển dụng & Pre-employment, gồm 3 sub-module đi theo một chuỗi xuyên suốt duy nhất:
<!-- DOCX_P0017 -->
M03.01 — Requisition & Job Posting: nhu cầu tuyển dụng (Employee Requisition, gọi tắt là ER), soạn mô tả công việc (JD) ngay trên form, trình duyệt tới HR Manager (có CC cho HR), HR chuẩn bị văn bản trình nội bộ (IOM), IOM đi qua DGM rồi GM, khi được duyệt thì đăng Job Ad kèm JD lên website và gửi email cho toàn bộ nhân viên, quản lý vòng đời posting và cổng nhận hồ sơ công khai.
<!-- DOCX_P0018 -->
M03.02 — CV & Candidate: thu thập CV, tạo hồ sơ candidate gắn theo vacancy, lưu trữ toàn diện (thông tin cá nhân, liên hệ, học vấn, kinh nghiệm, lương, nguồn, lịch sử phỏng vấn và đánh giá), quản lý tags, trạng thái pipeline, tìm kiếm và talent pool, phát hiện trùng và gộp hồ sơ, đồng thuận và lưu giữ dữ liệu, phân quyền dữ liệu nhạy cảm.
<!-- DOCX_P0019 -->
M03.03 — Selection, Offer & Pre-employment: báo cáo phỏng vấn và đề xuất (HR cùng Interviewers trình Line Manager rồi Management), sinh Offer Letter và salary proposal, theo dõi trạng thái cuối của candidate (Accepted, Rejected, Expired, Withdrawn), khám sức khỏe đầu vào (health check), sinh biểu mẫu pre-employment và gửi tới các PIC, checklist pre-employment có bằng chứng và hạn hoàn thành, thu thập hồ sơ bắt buộc, và bàn giao candidate trúng tuyển sang employee (hand-off).
<!-- DOCX_P0020 -->
Chuỗi tổng thể của module là Requisition → Approval/IOM → Posting → CV → Interview → Offer → Acceptance → Health Check → Checklist → Onboarding.
<!-- DOCX_P0021 -->
Nội dung tuyển dụng trong tài liệu nguồn xuất hiện trùng lặp ở hai bản tài liệu gốc. Tài liệu URD này đã gộp các bản trùng thành một đặc tả thống nhất, và khi hai bản mô tả cùng một nội dung ở mức chi tiết khác nhau thì ưu tiên bản chi tiết hơn. Những điểm hai bản mâu thuẫn hoặc còn thiếu được đánh dấu bằng dòng ghi chú đỏ để chờ khách hàng xác nhận, thay vì tự ý chọn một phía.
<!-- DOCX_P0022 -->
## Quy ước tài liệu
<!-- DOCX_P0023 -->
Mỗi sub-module được cấu trúc: Mục đích → Actors → Sơ đồ Workflow → Workflow duyệt → Use Cases (mỗi use case 1 mục riêng, kèm giải thích, mô tả, fields, workflow và ràng buộc) → Business Rules → Ma trận Email → Báo cáo → Settings → Phụ thuộc.
<!-- DOCX_P0024 -->
Mỗi use case là một mục tự chứa: Giải thích (use case là gì, phục vụ ai), Mô tả (actor, trigger, điều kiện trước, luồng chính 5-8 bước, điều kiện sau, ngoại lệ), Fields (bảng gồm số thứ tự, tên field, kiểu, bắt buộc, mô tả và ràng buộc cụ thể của màn hình hoặc form thuộc use case đó), Workflow (chuỗi duyệt riêng, hoặc ghi rõ không cần duyệt đối với các use case xem, xuất và hệ thống nền), và Ràng buộc chính (các ràng buộc quan trọng viết bằng lời văn).
<!-- DOCX_P0025 -->
Bảng fields trong mọi use case đều có 5 cột: STT, Field, Kiểu, Bắt buộc, Mô tả và ràng buộc.
<!-- DOCX_P0026 -->
Các dòng ghi chú màu đỏ đánh dấu những điểm cần khách hàng xác nhận. Khi đã xác nhận, chỉ cần sửa đúng dòng ghi chú đó mà không phải viết lại use case.
<!-- DOCX_P0027 -->
Tài liệu này không dùng mã yêu cầu hay mã use case. Mọi tham chiếu chéo đều ghi rõ số mục (ví dụ xem 3.4, xem 2.3) để dễ tra cứu.
<!-- DOCX_P0028 -->
## Tài liệu tham chiếu
<!-- DOCX_TABLE_002 -->
| Tài liệu |
| --- |
| Hồ sơ yêu cầu hr/docs/requirements/03-recruitment/README.md — mục tiêu, chuỗi tuyển dụng, phụ thuộc module, đầu việc cấp module |
| Hồ sơ yêu cầu hr/docs/requirements/03-recruitment/01-requisition-and-job-posting.md — workflow nguồn, yêu cầu chung, dữ liệu tối thiểu, đầu việc triển khai |
| Hồ sơ yêu cầu hr/docs/requirements/03-recruitment/02-cv-and-candidate-management.md — thu thập CV, kho candidate, chức năng, business rules |
| Hồ sơ yêu cầu hr/docs/requirements/03-recruitment/03-selection-offer-preemployment.md — recruitment approval, pre-employment checklist, hand-off sang Staff Management |
| Bộ câu hỏi khách hàng 03-recruitment — requisition và job posting, CV và candidate, selection offer và pre-employment |
| Yêu cầu phê duyệt, thông báo, đính kèm, sinh tài liệu PDF (module dùng chung M01) |
| Yêu cầu tổ chức, position và schema onboarding employee (module dùng chung M02) |
| Yêu cầu bảo mật và riêng tư form công khai (module dùng chung M07) |
<!-- DOCX_P0029 -->
# Actors & Workflow dùng chung
<!-- DOCX_P0030 -->
## Actors dùng chung
<!-- DOCX_TABLE_003 -->
| STT | Actor | Vai trò trong M03 |
| --- | --- | --- |
| 1 | Candidate / Internet User | Người tìm việc ngoài hệ thống. Chỉ được xem tin đăng còn hiệu lực, nộp information form và đính kèm CV. Không có tài khoản nội bộ, không xem được dữ liệu nội bộ |
| 2 | Line Manager / Hiring Manager | Khởi tạo Employee Requisition, soạn JD trên form, nhận báo cáo phỏng vấn và đề xuất, tham gia quyết định chọn candidate cho đơn vị mình |
| 3 | HR Recruiter | Nhận CC khi ER được submit, thu thập và sàng lọc CV, tạo và chăm sóc candidate record, điều phối phỏng vấn, chuẩn bị offer và checklist pre-employment |
| 4 | HR Manager | Nhận ER do Line Manager submit, review ER, chuẩn bị ER IOM, đăng tin và gửi email toàn staff, duyệt các bước thuộc thẩm quyền HR, giám sát toàn bộ pipeline |
| 5 | Interviewer / Panel | Tham gia phỏng vấn, ghi nhận xét và chấm điểm, ký báo cáo phỏng vấn và khuyến nghị cùng HR |
| 6 | Deputy General Manager (DGM) | Cấp duyệt IOM sau HR, cấp duyệt thuộc Management đối với báo cáo phỏng vấn và offer theo phân quyền |
| 7 | General Manager (GM) | Cấp duyệt cuối của IOM, cấp phê duyệt cao nhất của offer và các quyết định thuộc Management |
| 8 | PIC checklist | Người chịu trách nhiệm từng đầu việc pre-employment (thu hồ sơ, xác minh, cấp phát, hướng dẫn). Nhận form do HR sinh và gửi tới, cập nhật bằng chứng và trạng thái hoàn thành |
| 9 | Hệ thống dùng chung M01 / M02 / M07 | M01 cung cấp approval, notification, attachment, sinh PDF. M02 cung cấp organization, position và schema onboarding employee. M07 cung cấp bảo mật và riêng tư cho form công khai nhận CV từ Internet |
<!-- DOCX_P0031 -->
## Workflow tuyển dụng và approval
<!-- DOCX_P0032 -->
Chuỗi tổng thể của module:
<!-- DOCX_P0033 -->
Line Manager khởi tạo Employee Requisition và soạn JD ngay trên form.
<!-- DOCX_P0034 -->
Submit ER tới HR Manager, đồng thời CC cho HR.
<!-- DOCX_P0035 -->
HR chuẩn bị ER IOM.
<!-- DOCX_P0036 -->
IOM đi qua DGM rồi GM.
<!-- DOCX_P0037 -->
Khi IOM được approve, HR đăng Job Ad cùng JD lên website (nếu có) và gửi email tới toàn bộ staff.
<!-- DOCX_P0038 -->
Thu thập CV từ cổng công khai và các nguồn khác, tạo candidate record theo vacancy.
<!-- DOCX_P0039 -->
Tổ chức phỏng vấn, lập interview report và recommendation: HR và Interviewers trình Line Manager rồi trình Management.
<!-- DOCX_P0040 -->
Hệ thống sinh Offer Letter và salary proposal, trình duyệt, gửi candidate và theo dõi phản hồi Accepted, Rejected, Expired, Withdrawn.
<!-- DOCX_P0041 -->
Candidate trúng tuyển thực hiện pre-employment health check.
<!-- DOCX_P0042 -->
HR sinh pre-employment forms, gửi tới các PIC, theo dõi checklist tới khi hoàn thành.
<!-- DOCX_P0043 -->
Khi đáp ứng đủ điều kiện onboarding đã chốt, dữ liệu candidate và pre-employment được dùng để tạo employee draft (hand-off sang Staff Management).
<!-- DOCX_P0044 -->
Module này dùng hai họ approval chính, cộng thêm nhánh duyệt offer:
<!-- DOCX_TABLE_004 -->
| Họ | Chuỗi duyệt | Áp dụng cho |
| --- | --- | --- |
| Họ requisition (ER → IOM) | Originator (Line Manager) → HR Manager (đồng thời CC HR) → HR chuẩn bị ER IOM → DGM → GM (Final Approve) | M03.01 Employee Requisition và IOM |
| Họ selection (Interview → Management) | HR + Interviewers (lập report và recommendation) → Line Manager → Management (gồm DGM và GM theo phân quyền) | M03.03 báo cáo phỏng vấn và đề xuất chọn candidate |
| Nhánh offer approval | HR Recruiter chuẩn bị Offer Letter và salary proposal → HR Manager review → Line Manager xác nhận → Management phê duyệt theo ngưỡng (grade, amount, budget variance) | M03.03 offer và salary proposal |
<!-- DOCX_P0045 -->
Quy tắc chung: reject ở bất kỳ cấp nào thì hồ sơ quay về trạng thái cần xử lý lại tại người chuẩn bị, kèm lý do bắt buộc. Người chuẩn bị chỉnh sửa và trình lại thì luồng chạy lại từ đầu của họ đó. Mọi hành động duyệt, từ chối, trả về đều được ghi audit kèm người thực hiện và thời điểm.
<!-- DOCX_P0046 -->
Ghi chú — cần khách hàng xác nhận: định nghĩa chính xác của management trong họ selection gồm những role và cấp nào, thứ tự duyệt giữa dgm và gm có song song hay tuần tự, và panel phỏng vấn có biểu quyết chung một lần hay mỗi interviewer ký nhận xét riêng rồi mới tổng hợp.
<!-- DOCX_P0047 -->
Ghi chú — cần khách hàng xác nhận: danh mục position do hr quản lý nằm hẳn trong recruitment hay dùng chung danh mục position của m02, khi tạo requisition có được đề xuất position mới chưa tồn tại trong danh mục hay không, và ai là người phê duyệt position mới đó.
<!-- DOCX_P0048 -->
## Kênh posting, consent và bảo mật lương
<!-- DOCX_P0049 -->
Kênh posting
<!-- DOCX_P0050 -->
Kênh nội bộ gồm website của công ty (đăng Job Ad kèm JD khi có website) và email gửi tới toàn bộ staff sau khi IOM được duyệt.
<!-- DOCX_P0051 -->
Kênh bên ngoài và các kênh bổ sung (trang tuyển dụng, mạng xã hội, agency) do HR quản lý việc publish và unpublish, do chính sách kênh chưa được chốt nên toàn bộ danh sách kênh ngoài website và email nội bộ đều chờ xác nhận.
<!-- DOCX_P0052 -->
Mỗi tin đăng có thời gian hiệu lực (posting start và end). Internet user chỉ được submit information form và attach CV vào recruitment còn trong thời gian hiệu lực.
<!-- DOCX_P0053 -->
Consent và retention
<!-- DOCX_P0054 -->
Mọi CV và hồ sơ candidate thu qua cổng công khai đều phải có consent (đồng thuận xử lý dữ liệu) được ghi nhận kèm nội dung, phiên bản, mục đích, kênh và thời điểm.
<!-- DOCX_P0055 -->
Dữ liệu candidate có kỳ lưu giữ (retention) và cơ chế ẩn danh hoặc xóa theo chính sách và pháp lý. Hết kỳ lưu giữ mà không có legal hold thì hệ thống ẩn danh hoặc xóa theo cấu hình đã chốt.
<!-- DOCX_P0056 -->
Khi bàn giao sang employee, hệ thống tuyệt đối không sao chép attachment hay field nào chưa có consent.
<!-- DOCX_P0057 -->
Bảo mật lương
<!-- DOCX_P0058 -->
Expected salary, current salary, salary proposal, assessment và interview notes là dữ liệu hạn chế. Toàn bộ interviewer không mặc định được xem các dữ liệu này.
<!-- DOCX_P0059 -->
Quyền xem được phân theo role: HR Recruiter, HR Manager, Line Manager, Management và người được ủy quyền cụ thể. Màn hình và báo cáo phải ẩn các cột nhạy cảm với người không có quyền.
<!-- DOCX_P0060 -->
Ghi chú — cần khách hàng xác nhận: kỳ lưu giữ cv và hồ sơ candidate là bao lâu tính từ mốc nào (lần tương tác cuối, ngày bị loại, ngày rút hồ sơ hay ngày đóng requisition), ẩn danh hay xóa những field và attachment nào, ai duyệt ngoại lệ và legal hold được áp dụng thế nào, cùng căn cứ pháp lý áp dụng cho toàn bộ chính sách này.
<!-- DOCX_P0061 -->
# M03.01 — Requisition & Job Posting
<!-- DOCX_P0062 -->
## Mục đích
<!-- DOCX_P0063 -->
Quản lý toàn bộ vòng đời của nhu cầu tuyển dụng, từ lúc Line Manager nêu nhu cầu cho tới khi tin tuyển dụng được đăng và đóng lại. Cụ thể gồm khởi tạo Employee Requisition với đầy đủ thông tin (mã requisition, công ty, phòng ban, position, headcount, loại hình tuyển dụng, lý do trống vị trí, ngày bắt đầu mong muốn, JD, hiring manager, recruiter), soạn JD ngay trên form với trình soạn thảo và template, submit ER tới HR Manager đồng thời CC cho HR, HR review và chuẩn bị ER IOM, trình IOM qua DGM rồi GM, kiểm tra position và headcount trước khi duyệt, sau khi IOM được approve thì đăng Job Ad kèm JD lên website (nếu có) và gửi email tới toàn bộ staff, quản lý vòng đời posting (mở, hết hạn, đóng, mở lại) bằng job tự động quét expiry, cung cấp cổng công khai cho internet user nộp information form và attach CV (có chống abuse, consent và upload an toàn), xem danh sách ER và posting kèm filter, xuất ER và IOM ra PDF, duyệt hoặc từ chối ER ở từng cấp, đóng hoặc hủy requisition kèm xử lý các candidate đang active, và gửi email thông báo tại mọi sự kiện quan trọng của luồng.
<!-- DOCX_P0064 -->
Quy tắc then chốt: mỗi recruitment gắn với một position xác định, HR quản lý danh sách position, và internet user chỉ được nộp hồ sơ vào recruitment còn trong thời gian hiệu lực. Mọi tin đăng và IOM sau khi duyệt đều giữ nguyên phiên bản làm bằng chứng, không sửa trực tiếp.
<!-- DOCX_P0065 -->
## Actors
<!-- DOCX_P0066 -->
Line Manager (khởi tạo ER và soạn JD), HR Recruiter (nhận CC, hỗ trợ chuẩn bị, quản lý posting), HR Manager (nhận submit, review, chuẩn bị IOM, đăng tin), DGM và GM (duyệt IOM), Candidate và Internet User (nộp hồ sơ công khai), cùng các hệ thống dùng chung M01 (approval, notification, attachment, PDF), M02 (organization, position, employee onboarding schema), M07 (bảo mật form công khai) — xem Mục 2.1.
<!-- DOCX_P0067 -->
## Sơ đồ Workflow
<!-- DOCX_P0068 -->
![Embedded DOCX image image1.png](assets-v2/image1.png)
<!-- DOCX_P0069 -->
Luồng requisition tới job posting
<!-- DOCX_P0070 -->
## Workflow duyệt và vòng đời posting
<!-- DOCX_P0071 -->
Workflow duyệt ER và IOM theo người khởi tạo:
<!-- DOCX_TABLE_005 -->
| Người khởi tạo | Chuỗi duyệt |
| --- | --- |
| Line Manager | HR Manager (đồng thời CC HR) → HR chuẩn bị ER IOM → DGM → GM (Final Approve) |
| HR Manager tự khởi tạo ER cho đơn vị mình | HR chuẩn bị ER IOM → DGM → GM (Final Approve), người chuẩn bị không được tự duyệt bước HR |
| Ban Giám đốc khởi tạo ER | HR chuẩn bị ER IOM → cấp Management còn lại duyệt tới GM (Final Approve) |
<!-- DOCX_P0072 -->
Submit → ER sang trạng thái chờ HR review, hệ thống gửi email tới HR Manager và CC HR.
<!-- DOCX_P0073 -->
HR review → HR kiểm tra position, headcount, JD và tính đầy đủ, sau đó chuẩn bị ER IOM. Hồ sơ thiếu thì trả về Line Manager kèm lý do.
<!-- DOCX_P0074 -->
Duyệt IOM → DGM duyệt trước, sau đó GM duyệt cuối (Final Approve). Reject ở bất kỳ cấp nào thì ER và IOM quay về người chuẩn bị kèm lý do.
<!-- DOCX_P0075 -->
Sau Final Approve → HR được phép đăng Job Ad kèm JD và gửi email toàn staff. Posting chỉ được mở khi IOM đã ở trạng thái approved.
<!-- DOCX_P0076 -->
State machine của requisition: Draft → Submitted → HR Review → IOM Prepared → DGM Review → GM Review → Approved / Rejected / Returned. Từ Approved có thể đi tiếp tới Posted, Filled, On-hold, Cancelled, Expired, Reopened. Từ Rejected và Returned có thể Revise thành Draft mới liên kết bản cũ.
<!-- DOCX_P0077 -->
Vòng đời posting: Scheduled → Open → Expired / Closed / Filled. Posting hết hạn tự động chuyển Expired bằng job quét expiry. Posting Closed do HR đóng tay khi đủ hồ sơ hoặc requisition bị hủy. Posting có thể Reopen thành Open với ngày hiệu lực mới khi requisition được mở lại.
<!-- DOCX_P0078 -->
## Use Cases
<!-- DOCX_P0079 -->
14 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình (nút và trạng thái khác nhau), còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_006 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Khởi tạo ER và soạn JD (3.5.1) · Submit ER (3.5.2) · Duyệt và Từ chối ER (3.5.11) · Đóng và Hủy requisition (3.5.12) | Form Employee Requisition (nút thay đổi theo trạng thái) |
| HR review và chuẩn bị IOM (3.5.3) · Duyệt IOM DGM tới GM (3.5.4) · Xuất ER IOM PDF (3.5.10) | Màn hình IOM (soạn, trình duyệt, xuất PDF) |
| Quản lý Position và headcount validation (3.5.5) | Màn hình Position (HR quản lý) |
| Đăng Job Ad và JD (3.5.6) · Quản lý posting lifecycle và expiry job (3.5.7) | Màn hình Job Posting (đăng, đóng, mở lại, xem lịch sử) |
| Cổng public submit form và attach CV (3.5.8) | Trang public job và form ứng tuyển (ngoài hệ thống nội bộ) |
| Xem danh sách ER và posting (3.5.9) | Màn hình danh sách ER và Posting (lọc, tìm kiếm, xem chi tiết) |
| Gửi email thông báo (3.5.13) | Hệ thống — không có màn hình |
| Clone và mở lại requisition (3.5.14) | Form Employee Requisition (chế độ clone) |
<!-- DOCX_P0080 -->
→ 6 màn hình tổng cộng (Line Manager 1 · HR 3 · Approver dùng màn hình IOM 1 · Public 1) + 1 use case hệ thống nền.
<!-- DOCX_P0081 -->
### Khởi tạo Employee Requisition và soạn JD trên form
<!-- DOCX_P0082 -->
Giải thích: Line Manager nêu nhu cầu tuyển dụng bằng cách tạo Employee Requisition trên form, đồng thời soạn mô tả công việc (JD) ngay trên form bằng trình soạn thảo có template. Đây là điểm khởi đầu của toàn bộ chuỗi tuyển dụng nên form phải đủ thông tin để HR review mà không phải hỏi lại nhiều lần.
<!-- DOCX_P0083 -->
Mô tả
<!-- DOCX_P0084 -->
Actor: Line Manager (Hiring Manager)
<!-- DOCX_P0085 -->
Trigger: Đơn vị có nhu cầu tuyển (vị trí mới, thay thế người nghỉ, thuê tạm thời cho dự án, tuyển gộp nhiều headcount).
<!-- DOCX_P0086 -->
Điều kiện trước: Người tạo có quyền tạo ER cho đơn vị mình. Danh mục position đã có position cần tuyển, hoặc đã có cơ chế đề xuất position mới chờ xác nhận.
<!-- DOCX_P0087 -->
Luồng chính:
<!-- DOCX_P0088 -->
Chọn chức năng tạo Employee Requisition mới, hệ thống mở form trắng với mã requisition tạm.
<!-- DOCX_P0089 -->
Chọn công ty, phòng ban, position cần tuyển từ danh mục do HR quản lý.
<!-- DOCX_P0090 -->
Nhập headcount (số lượng cần tuyển), loại hình tuyển dụng, lý do trống vị trí, ngày bắt đầu mong muốn.
<!-- DOCX_P0091 -->
Chỉ định hiring manager và recruiter phụ trách requisition này.
<!-- DOCX_P0092 -->
Soạn JD ngay trên form bằng trình soạn thảo (mô tả công việc, yêu cầu, quyền lợi), có thể nạp từ template JD theo position.
<!-- DOCX_P0093 -->
Đính kèm tài liệu bổ sung nếu có (định biên, phê duyệt ngân sách bản scan).
<!-- DOCX_P0094 -->
Lưu nháp để làm tiếp sau, hoặc chuyển sang submit theo 3.5.2.
<!-- DOCX_P0095 -->
Điều kiện sau: ER ở trạng thái Draft, lưu đầy đủ nội dung đã nhập và lịch sử tạo.
<!-- DOCX_P0096 -->
Ngoại lệ: Chọn position không tồn tại thì hệ thống chặn và hướng dẫn đề xuất position mới. JD để trống các mục bắt buộc thì không cho submit ở bước sau.
<!-- DOCX_P0097 -->
Ghi chú — cần khách hàng xác nhận: form er và jd gồm những field và template nào, kiểm tra ngân sách và headcount availability có nằm trong scope không và lấy số liệu từ hệ thống nào, cùng các field bắt buộc gồm company, org, position, grade, location, employment type, openings, target date, hiring manager, recruiter, budget và compensation range ở mức nào.
<!-- DOCX_P0098 -->
Fields — Form Employee Requisition:
<!-- DOCX_TABLE_007 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Requisition Number | Chuỗi | Tự động | Mã duy nhất, sinh khi lưu lần đầu, không được sửa sau khi sinh |
| 2 | Company | Dropdown | Có | Công ty tuyển dụng, lấy từ danh mục tổ chức |
| 3 | Department | Dropdown | Có | Phòng ban có nhu cầu, mặc định là đơn vị của người tạo |
| 4 | Position | Dropdown | Có | Position xác định, lấy từ danh sách position do HR quản lý |
| 5 | Headcount | Số nguyên | Có | Số lượng cần tuyển, tối thiểu là 1, tối đa theo cấu hình |
| 6 | Employment Type | Dropdown | Có | Loại hình tuyển dụng (chính thức, tạm thời, dự án), chọn một giá trị |
| 7 | Vacancy Reason | Dropdown + Text | Có | Lý do trống vị trí (mới, thay thế, mở rộng), thay thế thì ghi rõ người tiền nhiệm |
| 8 | Target Start Date | Ngày | Có | Ngày mong muốn nhân sự mới bắt đầu, không được là ngày quá khứ |
| 9 | Hiring Manager | Reference | Có | Mặc định là người tạo, được đổi sang Line Manager khác cùng đơn vị |
| 10 | Recruiter | Reference | Có | HR Recruiter phụ trách, chọn từ danh sách HR |
| 11 | Job Description | Rich text | Có | Soạn trực tiếp trên form, hỗ trợ nạp từ template theo position |
| 12 | Yêu cầu và quyền lợi | Rich text | Có | Nằm trong JD, gồm yêu cầu bắt buộc và quyền lợi chính |
| 13 | Attachments | File | Không | Tài liệu bổ sung, mỗi file không quá dung lượng cấu hình |
| 14 | Status | Enum | Tự động | Draft, Submitted, HR Review, IOM Prepared, DGM Review, GM Review, Approved, Rejected, Returned, Posted, Filled, On-hold, Cancelled, Expired, Reopened |
| 15 | Người tạo và thời điểm | Reference + Ngày giờ | Tự động | Lưu người tạo thực tế và thời điểm tạo để audit |
| 16 | Ghi chú nội bộ | Text | Không | Chỉ HR và hiring manager thấy, không đưa lên tin đăng |
<!-- DOCX_P0099 -->
Workflow: Không cần duyệt khi khởi tạo — lưu Draft. Submit đi theo chuỗi tại Mục 3.4.
<!-- DOCX_P0100 -->
Ràng buộc chính: mỗi ER gắn với đúng một position xác định. JD soạn trực tiếp trên form và là một phần không tách rời của ER. Mã requisition sinh một lần và dùng xuyên suốt vòng đời.
<!-- DOCX_P0101 -->
### Submit ER tới HR Manager (CC HR)
<!-- DOCX_P0102 -->
Giải thích: Line Manager nộp ER đã soạn xong tới HR Manager để review, đồng thời hệ thống tự động CC cho HR (đội ngũ recruiter) để mọi người cùng nắm. Đây là bước chuyển ER từ nháp sang luồng duyệt chính thức.
<!-- DOCX_P0103 -->
Mô tả
<!-- DOCX_P0104 -->
Actor: Line Manager
<!-- DOCX_P0105 -->
Trigger: ER đã soạn đầy đủ, Line Manager bấm Submit trên form ER.
<!-- DOCX_P0106 -->
Điều kiện trước: ER ở trạng thái Draft. Mọi field bắt buộc đã nhập đủ. Position hợp lệ.
<!-- DOCX_P0107 -->
Luồng chính:
<!-- DOCX_P0108 -->
Bấm Submit trên form ER đang ở trạng thái Draft.
<!-- DOCX_P0109 -->
Hệ thống kiểm tra đầy đủ field bắt buộc và tính hợp lệ của JD.
<!-- DOCX_P0110 -->
Hệ thống kiểm tra position và headcount còn trống (validation theo 3.5.5).
<!-- DOCX_P0111 -->
Trạng thái ER chuyển sang Submitted, khóa sửa trực tiếp.
<!-- DOCX_P0112 -->
Hệ thống resolve HR Manager nhận duyệt theo đơn vị và công ty.
<!-- DOCX_P0113 -->
Gửi email tới HR Manager, đồng thời CC cho HR theo danh sách cấu hình.
<!-- DOCX_P0114 -->
Ghi audit log gồm người submit và thời điểm.
<!-- DOCX_P0115 -->
Điều kiện sau: ER chờ HR review. HR Manager và HR đều nhận được thông báo.
<!-- DOCX_P0116 -->
Ngoại lệ: Thiếu field bắt buộc thì giữ Draft và hiển thị lỗi từng dòng. Không resolve được HR Manager thì chặn submit và báo cho người tạo liên hệ admin.
<!-- DOCX_P0117 -->
Ghi chú — cần khách hàng xác nhận: chuỗi duyệt er có khác nhau theo position, company, loại headcount (mới hay thay thế), grade và budget variance hay không, trường hợp thay thế có cần chứng minh nhân sự tiền nhiệm đã nghỉ hay chưa, và danh sách hr nhận cc gồm những ai.
<!-- DOCX_P0118 -->
Fields — Xác nhận Submit (dialog trên form ER):
<!-- DOCX_TABLE_008 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Requisition Number | Chuỗi | Hiển thị | Mã ER sắp submit để người tạo đối chiếu lần cuối |
| 2 | Position và Headcount | Hiển thị | Hiển thị | Tóm tắt position và số lượng để xác nhận đúng nhu cầu |
| 3 | Người nhận duyệt | Reference | Tự động | HR Manager được resolve theo đơn vị, hiển thị trước khi submit |
| 4 | Danh sách CC | Danh sách | Tự động | Các HR nhận CC theo cấu hình, hiển thị để người tạo biết |
| 5 | Xác nhận JD | Checkbox | Có | Người tạo tick xác nhận JD đã đúng và đủ |
| 6 | Ghi chú gửi HR | Text | Không | Lời nhắn kèm khi submit, tối đa 500 ký tự |
| 7 | Trạng thái sau submit | Enum | Tự động | Luôn là Submitted, khóa sửa trực tiếp |
| 8 | Thời điểm submit | Ngày giờ | Tự động | Ghi nhận để tính SLA duyệt |
| 9 | Người submit | Reference | Tự động | Mặc định là người đang đăng nhập |
| 10 | Cảnh báo validation | Hiển thị | Tự động | Liệt kê lỗi thiếu field nếu có, chặn submit khi còn lỗi |
<!-- DOCX_P0119 -->
Workflow: Vào chuỗi ER tại Mục 3.4 (HR Manager review, CC HR).
<!-- DOCX_P0120 -->
Ràng buộc chính: chỉ ER ở Draft mới được submit. Submit khóa sửa trực tiếp, mọi thay đổi sau đó phải qua trả về hoặc revise. Email tới HR Manager và CC HR là bắt buộc, không được tắt.
<!-- DOCX_P0121 -->
### HR review và chuẩn bị ER IOM
<!-- DOCX_P0122 -->
Giải thích: HR Manager (cùng HR Recruiter hỗ trợ) kiểm tra ER đã submit về position, headcount, JD và tính đầy đủ, sau đó chuẩn bị văn bản trình nội bộ (IOM) để đưa lên DGM và GM. Đây là bước biến nhu cầu của đơn vị thành tờ trình chính thức của công ty.
<!-- DOCX_P0123 -->
Mô tả
<!-- DOCX_P0124 -->
Actor: HR Manager (chính), HR Recruiter (hỗ trợ chuẩn bị)
<!-- DOCX_P0125 -->
Trigger: ER mới ở trạng thái Submitted, HR Manager nhận email thông báo.
<!-- DOCX_P0126 -->
Điều kiện trước: ER ở trạng thái Submitted hoặc Returned đã được sửa lại. Danh mục position và headcount sẵn sàng để đối chiếu.
<!-- DOCX_P0127 -->
Luồng chính:
<!-- DOCX_P0128 -->
Mở ER từ danh sách chờ review, xem toàn bộ form và JD.
<!-- DOCX_P0129 -->
Đối chiếu position với danh mục, kiểm tra headcount còn trống và ngân sách (nếu thuộc scope).
<!-- DOCX_P0130 -->
Kiểm tra JD: đủ mục bắt buộc, ngôn từ phù hợp để đăng tuyển.
<!-- DOCX_P0131 -->
Nếu thiếu hoặc sai thì trả về Line Manager kèm lý do chi tiết từng mục.
<!-- DOCX_P0132 -->
Nếu đạt thì chuẩn bị ER IOM từ nội dung ER (số IOM, ngày, người ký, nội dung trình, đề xuất).
<!-- DOCX_P0133 -->
Đính kèm ER và JD vào IOM làm phụ lục, chốt phiên bản IOM.
<!-- DOCX_P0134 -->
Trình IOM lên DGM theo 3.5.4, trạng thái ER sang IOM Prepared rồi DGM Review.
<!-- DOCX_P0135 -->
Điều kiện sau: IOM ở trạng thái chờ DGM duyệt, liên kết chặt với ER nguồn.
<!-- DOCX_P0136 -->
Ngoại lệ: Position hoặc headcount không hợp lệ thì trả về kèm hướng dẫn sửa. Line Manager không sửa quá hạn cấu hình thì HR được quyền đóng ER theo 3.5.12.
<!-- DOCX_P0137 -->
Ghi chú — cần khách hàng xác nhận: template iom gồm những mục nào và có mấy phiên bản theo company hay loại tuyển dụng, số iom sinh theo quy tắc nào, ai ký iom, và khi hr trả về thì line manager có bao nhiêu ngày để sửa lại trước khi er bị đóng.
<!-- DOCX_P0138 -->
Fields — Màn hình chuẩn bị IOM:
<!-- DOCX_TABLE_009 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | IOM Number | Chuỗi | Tự động | Số IOM duy nhất, sinh khi chuẩn bị, không sửa sau khi sinh |
| 2 | IOM Date | Ngày | Có | Mặc định ngày hiện tại, được sửa trong ngày chuẩn bị |
| 3 | ER nguồn | Reference | Có | Liên kết tới ER đã duyệt review, không được đổi sau khi chốt |
| 4 | Người ký IOM | Reference | Có | Mặc định HR Manager, hiển thị chức danh kèm theo |
| 5 | Nội dung trình | Rich text | Có | Tóm tắt nhu cầu, position, headcount, lý do, đề xuất tuyển |
| 6 | Đề xuất phê duyệt | Text | Có | Kiến nghị cụ thể gửi DGM và GM (duyệt, duyệt có điều kiện) |
| 7 | Phụ lục ER và JD | Reference | Tự động | Đính kèm bản ER và JD đã chốt phiên bản |
| 8 | IOM Version | Số | Tự động | Bắt đầu từ 1, tăng mỗi lần sửa và trình lại sau khi bị trả về |
| 9 | Trạng thái IOM | Enum | Tự động | Draft, Waiting DGM, Waiting GM, Approved, Rejected, Returned |
| 10 | Người chuẩn bị | Reference | Tự động | HR thực hiện, lưu để audit |
| 11 | Lý do trả về (nếu có) | Text | Theo trường hợp | Bắt buộc khi HR trả ER về Line Manager |
| 12 | Hạn sửa lại | Ngày | Theo trường hợp | Đặt khi trả về, quá hạn thì HR được quyền đóng ER |
<!-- DOCX_P0139 -->
Workflow: HR review xong thì IOM vào chuỗi DGM rồi GM tại Mục 3.4.
<!-- DOCX_P0140 -->
Ràng buộc chính: IOM chỉ được chuẩn bị từ ER đã qua HR review đạt. Mỗi IOM chốt một phiên bản, sửa sau khi bị trả về thì tăng version. Người chuẩn bị IOM không được tự duyệt ở bước HR.
<!-- DOCX_P0141 -->
### Duyệt IOM từ DGM tới GM
<!-- DOCX_P0142 -->
Giải thích: DGM duyệt IOM trước, sau đó GM duyệt cuối (Final Approve). Khi GM duyệt xong, nhu cầu tuyển dụng chính thức được chấp thuận và HR được phép đăng tin. Đây là cổng kiểm soát cao nhất của requisition.
<!-- DOCX_P0143 -->
Mô tả
<!-- DOCX_P0144 -->
Actor: DGM, sau đó là GM
<!-- DOCX_P0145 -->
Trigger: IOM ở trạng thái chờ DGM, DGM nhận email thông báo.
<!-- DOCX_P0146 -->
Điều kiện trước: IOM đã chốt phiên bản, đính kèm ER và JD đầy đủ.
<!-- DOCX_P0147 -->
Luồng chính:
<!-- DOCX_P0148 -->
DGM mở IOM từ danh sách chờ duyệt, xem nội dung trình và phụ lục ER, JD.
<!-- DOCX_P0149 -->
DGM duyệt thì IOM sang chờ GM, hệ thống gửi email tới GM.
<!-- DOCX_P0150 -->
DGM từ chối hoặc trả về thì IOM kèm lý do quay về HR, HR xử lý và trình lại với version mới.
<!-- DOCX_P0151 -->
GM mở IOM đã qua DGM, xem toàn bộ lịch sử duyệt của DGM.
<!-- DOCX_P0152 -->
GM duyệt cuối (Final Approve) thì ER sang Approved, IOM sang Approved.
<!-- DOCX_P0153 -->
Hệ thống gửi email báo approved tới HR Manager, HR Recruiter và Line Manager.
<!-- DOCX_P0154 -->
HR được quyền đăng tin và gửi email toàn staff theo 3.5.6.
<!-- DOCX_P0155 -->
Điều kiện sau: ER và IOM ở trạng thái Approved, sẵn sàng cho posting.
<!-- DOCX_P0156 -->
Ngoại lệ: DGM đi vắng quá hạn cấu hình thì áp dụng cơ chế ủy quyền của M01. GM từ chối thì toàn bộ ER quay về HR kèm lý do của GM.
<!-- DOCX_P0157 -->
Ghi chú — cần khách hàng xác nhận: khi đơn vị có hai dgm thì cả hai cùng duyệt hay chỉ cần một người duyệt, thời hạn duyệt tối đa của từng cấp là bao lâu, và cơ chế ủy quyền duyệt khi dgm hoặc gm đi vắng được áp dụng thế nào.
<!-- DOCX_P0158 -->
Fields — Màn hình duyệt IOM:
<!-- DOCX_TABLE_010 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | IOM Number | Chuỗi | Hiển thị | Định danh IOM đang duyệt |
| 2 | ER nguồn | Reference | Hiển thị | Link sang ER để xem chi tiết gốc |
| 3 | Nội dung trình | Rich text | Hiển thị | Nội dung HR đã chuẩn bị, không sửa tại màn hình duyệt |
| 4 | Phụ lục JD | Reference | Hiển thị | JD đã chốt phiên bản để approver đối chiếu |
| 5 | Lịch sử duyệt | Danh sách | Tự động | Các cấp đã duyệt kèm người và thời điểm |
| 6 | Quyết định | Dropdown | Có | Duyệt, Từ chối, Trả về để sửa |
| 7 | Lý do | Text | Theo trường hợp | Bắt buộc khi Từ chối hoặc Trả về, tối đa 1000 ký tự |
| 8 | Điều kiện duyệt (nếu có) | Text | Không | Ghi điều kiện kèm theo khi duyệt có điều kiện |
| 9 | Chữ ký duyệt | Reference | Tự động | Ghi người duyệt thực tế và thời điểm để audit |
| 10 | Trạng thái sau duyệt | Enum | Tự động | Chuyển theo quyết định và cấp duyệt hiện tại |
<!-- DOCX_P0159 -->
Workflow: Chuỗi DGM rồi GM tại Mục 3.4. GM duyệt là Final Approve.
<!-- DOCX_P0160 -->
Ràng buộc chính: IOM phải qua DGM trước khi tới GM, không được bỏ cấp. Reject hoặc trả về ở bất kỳ cấp nào cũng phải có lý do và quay về HR. Chỉ IOM Approved mới được đăng tin.
<!-- DOCX_P0161 -->
### Quản lý Position và headcount validation
<!-- DOCX_P0162 -->
Giải thích: HR quản lý danh sách position dùng cho tuyển dụng và hệ thống kiểm tra headcount còn trống mỗi khi tạo, submit và duyệt ER. Đây là chốt chặn để không tuyển vượt định biên.
<!-- DOCX_P0163 -->
Mô tả
<!-- DOCX_P0164 -->
Actor: HR Manager và HR Recruiter (quản lý), Hệ thống (tự động validation)
<!-- DOCX_P0165 -->
Trigger: HR cập nhật danh mục position, hoặc có ER được tạo, submit, duyệt cần kiểm tra.
<!-- DOCX_P0166 -->
Điều kiện trước: Danh mục tổ chức và định biên của M02 sẵn sàng để đối chiếu.
<!-- DOCX_P0167 -->
Luồng chính:
<!-- DOCX_P0168 -->
HR thêm, sửa, khóa position trong danh sách (mã, tên, đơn vị, grade, định biên).
<!-- DOCX_P0169 -->
Khi ER chọn position, hệ thống hiển thị định biên, đã tuyển, còn trống.
<!-- DOCX_P0170 -->
Khi submit ER, hệ thống kiểm tra headcount yêu cầu không vượt số còn trống.
<!-- DOCX_P0171 -->
Khi HR review và khi duyệt IOM, hệ thống kiểm tra lại một lần nữa.
<!-- DOCX_P0172 -->
Vượt headcount thì cảnh báo và chặn submit hoặc duyệt, hướng dẫn xin bổ sung định biên.
<!-- DOCX_P0173 -->
Khi candidate trúng tuyển và hand-off sang employee, headcount còn trống giảm tương ứng.
<!-- DOCX_P0174 -->
Khi requisition bị hủy hoặc hết hạn mà chưa tuyển đủ, headcount được giải phóng.
<!-- DOCX_P0175 -->
Điều kiện sau: Danh mục position luôn phản ánh đúng định biên và số còn trống.
<!-- DOCX_P0176 -->
Ngoại lệ: Trường hợp tuyển thay thế người sắp nghỉ mà nhân sự cũ chưa rời hệ thống thì áp dụng quy tắc thay thế chờ xác nhận.
<!-- DOCX_P0177 -->
Ghi chú — cần khách hàng xác nhận: danh mục position do hr quản lý nằm hẳn trong recruitment hay dùng chung danh mục của m02 và đồng bộ thế nào, headcount và ngân sách được giữ chỗ từ lúc nào (draft, submit hay approve) và khi hủy hoặc hết hạn requisition thì hoàn trả ra sao, cùng requisition thay thế, tuyển mới, thuê tạm thời và tuyển gộp mỗi loại cần kiểm tra position và incumbent khác nhau thế nào.
<!-- DOCX_P0178 -->
Fields — Màn hình Position:
<!-- DOCX_TABLE_011 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Position Code | Chuỗi | Có | Mã duy nhất, không trùng, không sửa sau khi đã dùng cho ER |
| 2 | Position Name | Chuỗi | Có | Tên position, tối đa 200 ký tự |
| 3 | Company | Dropdown | Có | Công ty sở hữu position |
| 4 | Department | Dropdown | Có | Đơn vị sở hữu position |
| 5 | Grade | Dropdown | Không | Cấp bậc, dùng cho phân quyền duyệt offer sau này |
| 6 | Định biên | Số nguyên | Có | Tổng headcount được phép, tối thiểu là 1 |
| 7 | Đã tuyển | Số nguyên | Tự động | Số đã hand-off thành employee, hệ thống tự tính |
| 8 | Còn trống | Số nguyên | Tự động | Bằng định biên trừ đã tuyển trừ đang giữ chỗ |
| 9 | Trạng thái | Enum | Có | Active, Locked, Closed, chỉ Active mới được chọn cho ER mới |
| 10 | Người cập nhật | Reference | Tự động | Lưu HR sửa cuối và thời điểm để audit |
| 11 | Hiệu lực từ | Ngày | Có | Ngày position bắt đầu được dùng |
| 12 | Hiệu lực đến | Ngày | Không | Để trống nghĩa là còn hiệu lực, hết hiệu lực thì tự khóa |
<!-- DOCX_P0179 -->
Workflow: Không cần duyệt (quản trị danh mục). Validation headcount chạy tự động tại các bước tạo, submit và duyệt.
<!-- DOCX_P0180 -->
Ràng buộc chính: ER chỉ được chọn position đang Active. Headcount yêu cầu không được vượt số còn trống tại thời điểm submit và duyệt. Mọi thay đổi định biên đều ghi audit.
<!-- DOCX_P0181 -->
### Đăng Job kèm JD lên website và gửi email toàn staff
<!-- DOCX_P0182 -->
Giải thích: Sau khi IOM được GM duyệt, HR đăng Job kèm JD lên website của công ty (nếu có) và gửi email thông báo tuyển dụng tới toàn bộ staff để thu hút ứng viên nội bộ và giới thiệu. Đây là bước đưa nhu cầu đã duyệt ra công khai.
<!-- DOCX_P0183 -->
Mô tả
<!-- DOCX_P0184 -->
Actor: HR Recruiter (đăng tin), HR Manager (xác nhận trước khi đăng)
<!-- DOCX_P0185 -->
Trigger: ER và IOM ở trạng thái Approved.
<!-- DOCX_P0186 -->
Điều kiện trước: IOM đã Approved. JD đã chốt phiên bản. Nội dung đăng đã loại bỏ các field nội bộ mật.
<!-- DOCX_P0187 -->
Luồng chính:
<!-- DOCX_P0188 -->
HR mở ER đã approved, chọn đăng Job Ad mới từ nội dung ER và JD.
<!-- DOCX_P0189 -->
Soạn tiêu đề tin, tóm tắt công việc, yêu cầu chính, quyền lợi, cách ứng tuyển, hạn nộp.
<!-- DOCX_P0190 -->
HR Manager xác nhận nội dung đăng trước khi public.
<!-- DOCX_P0191 -->
Đăng tin lên website của công ty kèm JD đầy đủ, đặt ngày bắt đầu và ngày hết hạn.
<!-- DOCX_P0192 -->
Gửi email thông báo tuyển dụng tới toàn bộ staff theo danh sách hiện tại.
<!-- DOCX_P0193 -->
Trạng thái ER chuyển sang Posted, posting chuyển sang Open.
<!-- DOCX_P0194 -->
Ghi audit gồm người đăng, kênh, thời điểm đăng.
<!-- DOCX_P0195 -->
Điều kiện sau: Tin đăng ở trạng thái Open, candidate có thể nộp hồ sơ.
<!-- DOCX_P0196 -->
Ngoại lệ: Website không có chức năng đăng tin thì chỉ gửi email nội bộ và dùng kênh khác chờ xác nhận. Đăng lỗi (website lỗi) thì posting ở trạng thái chờ đăng lại, không mất nội dung đã soạn.
<!-- DOCX_P0197 -->
Ghi chú — cần khách hàng xác nhận: cụm từ nếu có nghĩa là đăng website là tùy chọn hay bắt buộc ngoài scope, website hiện có api hay cms nào để tích hợp đăng tin tự động hay phải đăng tay, email tới toàn staff do hệ thống gửi tự động ngay khi duyệt hay hr bấm xác nhận mới gửi, và những field nội bộ mật nào tuyệt đối không được đưa lên tin đăng công khai.
<!-- DOCX_P0198 -->
Fields — Form đăng Job:
<!-- DOCX_TABLE_012 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | ER nguồn | Reference | Có | ER đã approved, không đổi sau khi tạo tin đăng |
| 2 | Tiêu đề tin | Chuỗi | Có | Tối đa 200 ký tự, rõ position và đơn vị |
| 3 | Tóm tắt công việc | Text | Có | Đoạn ngắn thu hút, tối đa 1000 ký tự |
| 4 | JD đầy đủ | Rich text | Có | Lấy từ JD đã chốt, được rút gọn cho bản public nếu cần |
| 5 | Yêu cầu chính | Text | Có | Các yêu cầu bắt buộc hiển thị nổi bật |
| 6 | Quyền lợi | Text | Không | Hiển thị những quyền lợi được phép công khai |
| 7 | Cách ứng tuyển | Text | Có | Hướng dẫn nộp qua cổng public hoặc email liên hệ |
| 8 | Ngày bắt đầu đăng | Ngày | Có | Mặc định ngày đăng, được đặt lịch đăng tương lai |
| 9 | Ngày hết hạn | Ngày | Có | Phải sau ngày bắt đầu, hết hạn thì tự đóng nhận hồ sơ |
| 10 | Kênh đăng | Dropdown | Có | Website, email nội bộ, kênh khác (chờ chốt danh sách) |
| 11 | Người đăng | Reference | Tự động | HR thực hiện đăng |
| 12 | Người xác nhận | Reference | Có | HR Manager xác nhận trước khi public |
| 13 | Trạng thái posting | Enum | Tự động | Scheduled, Open, Expired, Closed, Filled |
| 14 | Nội dung loại bỏ | Hiển thị | Tự động | Liệt kê các field mật đã bị ẩn khỏi bản public |
<!-- DOCX_P0199 -->
Workflow: Cần HR Manager xác nhận nội dung trước khi public. Không cần duyệt nhiều cấp vì IOM đã Approved.
<!-- DOCX_P0200 -->
Ràng buộc chính: chỉ ER đã Approved mới được đăng tin. Bản public không bao giờ chứa salary range nội bộ hay field mật chưa được phép công khai. Mỗi tin đăng giữ nguyên phiên bản nội dung đã public làm bằng chứng.
<!-- DOCX_P0201 -->
### Quản lý posting lifecycle và expiry job
<!-- DOCX_P0202 -->
Giải thích: HR quản lý vòng đời tin đăng từ lúc lên lịch, mở nhận hồ sơ, hết hạn, đóng, cho tới mở lại. Job tự động quét tin hết hạn để chuyển trạng thái mà không cần HR canh tay từng tin.
<!-- DOCX_P0203 -->
Mô tả
<!-- DOCX_P0204 -->
Actor: HR Recruiter (quản lý tay), Hệ thống (job quét expiry tự động)
<!-- DOCX_P0205 -->
Trigger: Tới ngày bắt đầu, ngày hết hạn, HR thao tác đóng hoặc mở lại, requisition đủ người hoặc bị hủy.
<!-- DOCX_P0206 -->
Điều kiện trước: Posting đã tồn tại từ 3.5.6, gắn với ER cụ thể.
<!-- DOCX_P0207 -->
Luồng chính:
<!-- DOCX_P0208 -->
Posting tới ngày bắt đầu thì tự chuyển từ Scheduled sang Open và bắt đầu nhận hồ sơ.
<!-- DOCX_P0209 -->
Trong thời gian Open, hệ thống nhận hồ sơ từ cổng public và chuyển về candidate theo 3.5.8.
<!-- DOCX_P0210 -->
Job quét expiry chạy định kỳ, posting quá ngày hết hạn thì tự chuyển sang Expired và dừng nhận hồ sơ mới.
<!-- DOCX_P0211 -->
HR đóng tay posting (Closed) khi đủ hồ sơ, đủ người trúng tuyển, hoặc ER bị hủy.
<!-- DOCX_P0212 -->
Khi requisition tuyển đủ headcount thì posting liên quan chuyển sang Filled.
<!-- DOCX_P0213 -->
Khi ER được mở lại, HR tạo đợt Open mới với ngày hiệu lực mới thay vì sửa ngày cũ.
<!-- DOCX_P0214 -->
Mọi chuyển trạng thái đều ghi audit và gửi thông báo cho HR và hiring manager.
<!-- DOCX_P0215 -->
Điều kiện sau: Posting ở đúng trạng thái thực tế, cổng public chỉ nhận hồ sơ cho posting Open.
<!-- DOCX_P0216 -->
Ngoại lệ: Hồ sơ nộp đúng lúc posting vừa hết hạn thì áp dụng quy tắc late application chờ xác nhận. Job quét lỗi thì posting quá hạn ở trạng thái chờ xử lý và báo cho HR.
<!-- DOCX_P0217 -->
Ghi chú — cần khách hàng xác nhận: ngày mở và đóng tin dùng múi giờ nào, tin tự đóng theo ngày hết hạn hay theo số người đã tuyển đủ headcount hay cả hai, hồ sơ nộp trễ sau khi đóng được chấp nhận hay từ chối, và có cho đặt lịch đăng tin tương lai hay không.
<!-- DOCX_P0218 -->
Fields — Màn hình quản lý posting:
<!-- DOCX_TABLE_013 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Posting ID | Chuỗi | Tự động | Mã tin đăng duy nhất, sinh khi tạo từ ER |
| 2 | ER nguồn | Reference | Hiển thị | Link về ER để đối chiếu nhu cầu gốc |
| 3 | Tiêu đề tin | Chuỗi | Hiển thị | Lấy từ 3.5.6, sửa tiêu đề tạo phiên bản mới |
| 4 | Ngày bắt đầu | Ngày | Có | Ngày mở nhận hồ sơ, hỗ trợ lên lịch tương lai |
| 5 | Ngày hết hạn | Ngày | Có | Ngày dừng nhận hồ sơ, phải sau ngày bắt đầu |
| 6 | Trạng thái | Enum | Tự động | Scheduled, Open, Expired, Closed, Filled |
| 7 | Lý do đóng | Dropdown + Text | Theo trường hợp | Bắt buộc khi HR đóng tay (đủ hồ sơ, đủ người, hủy ER) |
| 8 | Số hồ sơ đã nhận | Số nguyên | Tự động | Đếm từ candidate gắn với posting này |
| 9 | Số đã trúng tuyển | Số nguyên | Tự động | Đếm candidate Accepted đã hand-off |
| 10 | Lịch sử trạng thái | Danh sách | Tự động | Mọi lần chuyển trạng thái kèm người và thời điểm |
| 11 | Cấu hình job quét | Hiển thị | Tự động | Tần suất quét expiry do admin cấu hình |
| 12 | Người thao tác cuối | Reference | Tự động | Lưu để audit |
<!-- DOCX_P0219 -->
Workflow: Đóng tay do HR thực hiện không cần duyệt thêm. Expiry do job tự động.
<!-- DOCX_P0220 -->
Ràng buộc chính: cổng public chỉ nhận hồ sơ khi posting Open. Ngày hiệu lực cũ không bao giờ bị sửa đè, mở lại là tạo đợt mới. Đóng posting không xóa hồ sơ đã nhận.
<!-- DOCX_P0221 -->
### Cổng public submit form và attach CV
<!-- DOCX_P0222 -->
Giải thích: Internet user xem tin đăng còn hiệu lực, điền information form và đính kèm CV để ứng tuyển mà không cần tài khoản nội bộ. Cổng này phải chống abuse, ghi nhận consent và upload file an toàn vì mở ra Internet.
<!-- DOCX_P0223 -->
Mô tả
<!-- DOCX_P0224 -->
Actor: Candidate / Internet User (nộp), Hệ thống (chống abuse, quét file, ghi consent)
<!-- DOCX_P0225 -->
Trigger: Ứng viên mở trang tin đăng còn hiệu lực và bấm ứng tuyển.
<!-- DOCX_P0226 -->
Điều kiện trước: Posting ở trạng thái Open và còn trong thời gian hiệu lực.
<!-- DOCX_P0227 -->
Luồng chính:
<!-- DOCX_P0228 -->
Ứng viên mở trang tin public, xem tiêu đề, JD rút gọn, hạn nộp.
<!-- DOCX_P0229 -->
Điền information form (họ tên, email, điện thoại, tóm tắt background, kinh nghiệm).
<!-- DOCX_P0230 -->
Tick đồng ý consent xử lý dữ liệu (bắt buộc), hệ thống ghi nội dung, phiên bản, thời điểm.
<!-- DOCX_P0231 -->
Đính kèm CV và file bổ sung theo định dạng và dung lượng cho phép.
<!-- DOCX_P0232 -->
Vượt kiểm tra chống abuse (mã xác nhận, giới hạn tần suất) thì được bấm nộp.
<!-- DOCX_P0233 -->
Hệ thống quét file an toàn, file sạch thì tạo candidate record ở M03.02 gắn với vacancy này.
<!-- DOCX_P0234 -->
Gửi email xác nhận đã nhận hồ sơ tới địa chỉ ứng viên đã khai.
<!-- DOCX_P0235 -->
Điều kiện sau: Hồ sơ nằm trong pipeline của vacancy, chờ HR sàng lọc.
<!-- DOCX_P0236 -->
Ngoại lệ: Posting hết hạn giữa lúc đang điền form thì khi nộp sẽ bị từ chối kèm thông báo. File nhiễm mã độc hoặc sai định dạng thì chặn và yêu cầu nộp lại.
<!-- DOCX_P0237 -->
Ghi chú — cần khách hàng xác nhận: ứng viên nộp hồ sơ ẩn danh hay phải có tài khoản, nội dung consent gồm những gì và có mấy phiên bản theo kênh, biện pháp chống abuse gồm mã xác nhận và giới hạn tần suất ở mức nào, cùng định dạng file, dung lượng tối đa và quy trình quét mã độc cho cv tải lên.
<!-- DOCX_P0238 -->
Fields — Form ứng tuyển public:
<!-- DOCX_TABLE_014 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Posting ứng tuyển | Reference | Tự động | Tin đăng đang mở mà ứng viên bấm ứng tuyển |
| 2 | Họ và tên | Chuỗi | Có | Tối đa 100 ký tự |
| 3 | Email | Email | Có | Đúng định dạng email, dùng để xác nhận và liên hệ |
| 4 | Điện thoại | Chuỗi | Có | Tối thiểu 8 ký tự số, cho phép mã vùng |
| 5 | Tóm tắt background | Text | Có | Tối đa 2000 ký tự |
| 6 | Kinh nghiệm làm việc | Text | Có | Vị trí, thời gian, công ty cũ, lĩnh vực công ty cũ |
| 7 | CV đính kèm | File | Có | Định dạng và dung lượng theo cấu hình, quét an toàn trước khi lưu |
| 8 | File bổ sung | File | Không | Chứng chỉ và tài liệu khác, tối đa số file cấu hình |
| 9 | Đồng ý consent | Checkbox | Có | Bắt buộc tick, ghi phiên bản và thời điểm |
| 10 | Mã xác nhận | Chuỗi | Có | Chống bot theo cấu hình chống abuse |
| 11 | Nguồn biết tin | Dropdown | Không | Phục vụ thống kê nguồn ứng viên |
| 12 | Thời điểm nộp | Ngày giờ | Tự động | Ghi nhận để đối chiếu hiệu lực posting |
<!-- DOCX_P0239 -->
Workflow: Không cần duyệt — nộp đạt kiểm tra thì tạo candidate record ngay.
<!-- DOCX_P0240 -->
Ràng buộc chính: chỉ posting Open mới nhận hồ sơ. Consent là bắt buộc, thiếu consent thì không được tạo hồ sơ. File đính kèm phải qua quét an toàn trước khi lưu trữ.
<!-- DOCX_P0241 -->
### Xem danh sách ER và posting kèm filter
<!-- DOCX_P0242 -->
Giải thích: Line Manager, HR và Management xem danh sách ER và tin đăng theo quyền của mình, lọc theo trạng thái, đơn vị, position và thời gian để theo dõi tiến độ tuyển dụng mà không cần hỏi nhau.
<!-- DOCX_P0243 -->
Mô tả
<!-- DOCX_P0244 -->
Actor: Line Manager (xem ER của đơn vị mình), HR Recruiter và HR Manager (xem toàn bộ), DGM và GM (xem để duyệt và giám sát)
<!-- DOCX_P0245 -->
Trigger: Mở màn hình danh sách ER hoặc danh sách posting.
<!-- DOCX_P0246 -->
Điều kiện trước: Người xem đã đăng nhập và có quyền xem recruitment.
<!-- DOCX_P0247 -->
Luồng chính:
<!-- DOCX_P0248 -->
Mở màn hình danh sách, hệ thống mặc định lọc theo phạm vi quyền của người xem.
<!-- DOCX_P0249 -->
Áp filter theo trạng thái, công ty, phòng ban, position, khoảng thời gian.
<!-- DOCX_P0250 -->
Tìm kiếm theo mã requisition, tiêu đề tin, tên hiring manager.
<!-- DOCX_P0251 -->
Xem grid tóm tắt (mã, position, headcount, trạng thái, hạn, người phụ trách).
<!-- DOCX_P0252 -->
Bấm vào dòng để mở chi tiết ER, IOM hoặc posting.
<!-- DOCX_P0253 -->
Xuất danh sách ra file để báo cáo khi cần.
<!-- DOCX_P0254 -->
Điều kiện sau: Người xem nắm được tiến độ, không thay đổi dữ liệu.
<!-- DOCX_P0255 -->
Ngoại lệ: Không có quyền thì danh sách trống kèm thông báo liên hệ HR. Dữ liệu lớn thì phân trang, không tải toàn bộ một lần.
<!-- DOCX_P0256 -->
Fields — Bộ lọc và grid danh sách:
<!-- DOCX_TABLE_015 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Lọc trạng thái | Dropdown | Không | Chọn một hoặc nhiều trạng thái ER và posting |
| 2 | Lọc công ty | Dropdown | Không | Giới hạn theo công ty |
| 3 | Lọc phòng ban | Dropdown | Không | Line Manager mặc định là đơn vị mình |
| 4 | Lọc position | Dropdown | Không | Giới hạn theo position |
| 5 | Khoảng thời gian | Ngày từ đến | Không | Lọc theo ngày tạo hoặc ngày đăng |
| 6 | Từ khóa | Chuỗi | Không | Tìm theo mã, tiêu đề, tên người phụ trách |
| 7 | Cột mã requisition | Hiển thị | Tự động | Link mở chi tiết ER |
| 8 | Cột position và headcount | Hiển thị | Tự động | Tóm tắt nhu cầu |
| 9 | Cột trạng thái | Hiển thị | Tự động | Trạng thái hiện tại, màu theo nhóm |
| 10 | Cột hạn posting | Hiển thị | Tự động | Ngày hết hạn tin đăng nếu có |
| 11 | Cột người phụ trách | Hiển thị | Tự động | Hiring manager và recruiter |
| 12 | Phân trang | Điều khiển | Tự động | Mặc định 25 dòng mỗi trang |
<!-- DOCX_P0257 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0258 -->
Ràng buộc chính: phạm vi xem theo quyền, Line Manager chỉ thấy đơn vị mình, HR thấy toàn bộ. Salary range nội bộ không hiển thị trong grid cho người không có quyền.
<!-- DOCX_P0259 -->
### Xuất ER và IOM ra PDF
<!-- DOCX_P0260 -->
Giải thích: Xuất ER và IOM (kèm JD và lịch sử duyệt) ra file PDF để lưu hồ sơ, trình ký tay khi cần, và làm bằng chứng cho các bước sau như đăng tin và kiểm toán.
<!-- DOCX_P0261 -->
Mô tả
<!-- DOCX_P0262 -->
Actor: HR Recruiter, HR Manager, Line Manager (xuất ER của mình)
<!-- DOCX_P0263 -->
Trigger: Bấm Export PDF trên chi tiết ER hoặc IOM.
<!-- DOCX_P0264 -->
Điều kiện trước: ER hoặc IOM đã tồn tại. Người xuất có quyền xem hồ sơ đó.
<!-- DOCX_P0265 -->
Luồng chính:
<!-- DOCX_P0266 -->
Mở chi tiết ER hoặc IOM cần xuất.
<!-- DOCX_P0267 -->
Bấm Export PDF, chọn mẫu (ER đầy đủ, IOM trình ký, bản rút gọn).
<!-- DOCX_P0268 -->
Hệ thống render PDF gồm nội dung, JD, phụ lục, lịch sử duyệt và chữ ký đã có.
<!-- DOCX_P0269 -->
File PDF gắn mã phiên bản trùng với phiên bản ER và IOM.
<!-- DOCX_P0270 -->
Tải file về hoặc lưu vào kho tài liệu của requisition.
<!-- DOCX_P0271 -->
Ghi audit ai xuất, lúc nào, mẫu nào.
<!-- DOCX_P0272 -->
Điều kiện sau: File PDF phản ánh đúng dữ liệu tại thời điểm xuất.
<!-- DOCX_P0273 -->
Ngoại lệ: Dữ liệu đang sửa dở chưa lưu thì cảnh báo lưu trước khi xuất. Mẫu PDF chưa cấu hình thì báo cho admin.
<!-- DOCX_P0274 -->
Ghi chú — cần khách hàng xác nhận: template pdf của er và iom gồm những mẫu nào, chữ ký hiển thị trên pdf là ký số hay tên và chức danh in sẵn, và pdf có đóng dấu phiên bản cùng mã tra cứu hay không.
<!-- DOCX_P0275 -->
Fields — Dialog xuất PDF:
<!-- DOCX_TABLE_016 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Đối tượng xuất | Dropdown | Có | ER đầy đủ, IOM trình ký, bản rút gọn |
| 2 | Phiên bản nguồn | Hiển thị | Tự động | Phiên bản ER và IOM dùng để render |
| 3 | Gồm JD | Checkbox | Không | Mặc định có, bỏ tick thì xuất không kèm JD |
| 4 | Gồm lịch sử duyệt | Checkbox | Không | Mặc định có đối với IOM |
| 5 | Ngôn ngữ | Dropdown | Không | Theo cấu hình mẫu có sẵn |
| 6 | Người xuất | Reference | Tự động | Lưu để audit |
| 7 | Thời điểm xuất | Ngày giờ | Tự động | In lên PDF làm căn cứ đối chiếu |
| 8 | Mã tra cứu | Chuỗi | Tự động | Mã duy nhất trên mỗi file PDF đã xuất |
| 9 | Nơi lưu | Dropdown | Không | Tải về hoặc lưu vào kho requisition |
| 10 | Watermark | Hiển thị | Tự động | Đóng dấu nháp nếu ER chưa approved |
<!-- DOCX_P0276 -->
Workflow: Không cần duyệt — xuất trực tiếp.
<!-- DOCX_P0277 -->
Ràng buộc chính: PDF luôn gắn phiên bản nguồn để đối chiếu. Bản của ER chưa approved phải có dấu hiệu phân biệt với bản chính thức.
<!-- DOCX_P0278 -->
### Duyệt và Từ chối ER
<!-- DOCX_P0279 -->
Giải thích: Các cấp có thẩm quyền (HR Manager ở bước review, DGM và GM ở bước IOM) ghi nhận quyết định duyệt, từ chối hoặc trả về trên ER và IOM. Đây là use case tổng hợp quyết định của mọi cấp trong họ requisition.
<!-- DOCX_P0280 -->
Mô tả
<!-- DOCX_P0281 -->
Actor: HR Manager, DGM, GM (mỗi cấp thao tác ở bước của mình)
<!-- DOCX_P0282 -->
Trigger: Email thông báo có hồ sơ chờ duyệt, approver mở danh sách chờ duyệt.
<!-- DOCX_P0283 -->
Điều kiện trước: Hồ sơ ở đúng trạng thái chờ cấp của approver. Approver không phải là người chuẩn bị ở bước đó.
<!-- DOCX_P0284 -->
Luồng chính:
<!-- DOCX_P0285 -->
Mở danh sách chờ duyệt, lọc theo đơn vị, position, ngày chờ.
<!-- DOCX_P0286 -->
Mở chi tiết ER, IOM, JD và lịch sử các cấp trước.
<!-- DOCX_P0287 -->
Kiểm tra position, headcount, JD, ngân sách (nếu thuộc scope).
<!-- DOCX_P0288 -->
Chọn Duyệt thì hồ sơ sang cấp tiếp theo, tới GM là Final Approve.
<!-- DOCX_P0289 -->
Chọn Từ chối thì nhập lý do bắt buộc, hồ sơ về HR kèm lý do.
<!-- DOCX_P0290 -->
Chọn Trả về để sửa thì ghi rõ từng mục cần sửa và hạn sửa.
<!-- DOCX_P0291 -->
Hệ thống gửi email theo ma trận tại 3.7 và ghi audit đầy đủ.
<!-- DOCX_P0292 -->
Điều kiện sau: Hồ sơ sang trạng thái mới, các bên liên quan đều nhận thông báo.
<!-- DOCX_P0293 -->
Ngoại lệ: Approver đi vắng thì áp dụng ủy quyền của M01, người được ủy quyền thao tác và ghi rõ ủy quyền. Hết hạn duyệt thì escalate theo cấu hình.
<!-- DOCX_P0294 -->
Fields — Màn hình duyệt ER:
<!-- DOCX_TABLE_017 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã requisition | Chuỗi | Hiển thị | Định danh hồ sơ đang duyệt |
| 2 | Position và headcount | Hiển thị | Hiển thị | Tóm tắt nhu cầu để quyết định nhanh |
| 3 | Nội dung ER và JD | Hiển thị | Hiển thị | Đọc toàn văn, không sửa tại màn hình duyệt |
| 4 | IOM (nếu đã có) | Reference | Hiển thị | Xem IOM gắn với ER |
| 5 | Lịch sử các cấp | Danh sách | Tự động | Ai đã duyệt, khi nào, ý kiến gì |
| 6 | Quyết định | Dropdown | Có | Duyệt, Từ chối, Trả về để sửa |
| 7 | Lý do | Text | Theo trường hợp | Bắt buộc khi Từ chối hoặc Trả về |
| 8 | Hạn sửa (khi trả về) | Ngày | Theo trường hợp | Đặt hạn cho người sửa lại |
| 9 | Người duyệt | Reference | Tự động | Ghi người thao tác thực tế, gồm cả ủy quyền |
| 10 | Thời điểm duyệt | Ngày giờ | Tự động | Ghi nhận để tính SLA |
| 11 | Ý kiến bổ sung | Text | Không | Ghi chú kèm quyết định duyệt |
| 12 | Trạng thái sau duyệt | Enum | Tự động | Chuyển theo quyết định và cấp hiện tại |
<!-- DOCX_P0295 -->
Workflow: Chuỗi ER tại Mục 3.4. Người chuẩn bị không được tự duyệt bước của mình.
<!-- DOCX_P0296 -->
Ràng buộc chính: mọi quyết định từ chối hoặc trả về đều bắt buộc có lý do. Duyệt ở cấp cuối (GM) là Final Approve và mở quyền đăng tin cho HR.
<!-- DOCX_P0297 -->
### Đóng và Hủy requisition
<!-- DOCX_P0298 -->
Giải thích: HR đóng requisition khi tuyển đủ, hết nhu cầu, hết hạn, hoặc hủy khi có quyết định dừng tuyển. Đóng và hủy phải xử lý dứt điểm posting đang mở và các candidate đang active để không bỏ lửng ứng viên.
<!-- DOCX_P0299 -->
Mô tả
<!-- DOCX_P0300 -->
Actor: HR Manager (quyết định), HR Recruiter (thực hiện)
<!-- DOCX_P0301 -->
Trigger: Tuyển đủ headcount, đơn vị báo dừng nhu cầu, posting hết hạn không gia hạn, IOM bị từ chối cuối.
<!-- DOCX_P0302 -->
Điều kiện trước: Người thao tác có quyền đóng và hủy requisition. ER không đang ở bước chờ duyệt cuối của GM (trừ khi GM yêu cầu hủy).
<!-- DOCX_P0303 -->
Luồng chính:
<!-- DOCX_P0304 -->
Mở ER cần đóng hoặc hủy, xem headcount đã tuyển và pipeline candidate đang active.
<!-- DOCX_P0305 -->
Chọn Đóng (đã hoàn thành) hoặc Hủy (dừng nhu cầu), nhập lý do bắt buộc.
<!-- DOCX_P0306 -->
Hệ thống liệt kê posting đang Open và candidate đang active để HR xác nhận xử lý.
<!-- DOCX_P0307 -->
Posting đang Open thì chuyển sang Closed kèm lý do.
<!-- DOCX_P0308 -->
Candidate đang active thì chuyển sang trạng thái đóng pipeline kèm thông báo (chi tiết tại M03.02 và M03.03).
<!-- DOCX_P0309 -->
Interview và offer đang dở thì dừng theo quy tắc đã chốt, headofft chưa xong thì không tạo employee mới.
<!-- DOCX_P0310 -->
Headcount đang giữ chỗ được giải phóng, trạng thái ER sang Closed hoặc Cancelled, gửi email cho các bên.
<!-- DOCX_P0311 -->
Điều kiện sau: Requisition dừng hẳn, không nhận hồ sơ mới, không phát sinh duyệt mới.
<!-- DOCX_P0312 -->
Ngoại lệ: Đóng nhầm thì dùng chức năng mở lại tại 3.5.14 thay vì sửa trạng thái tay. ER đã có offer Accepted thì phải hoàn tất hand-off trước khi đóng.
<!-- DOCX_P0313 -->
Ghi chú — cần khách hàng xác nhận: các trạng thái đóng, tạm dừng, hết hạn và mở lại gồm những trạng thái và điều kiện chuyển nào, lý do đóng và hủy có bắt buộc và có danh mục chuẩn hay không, và candidate đang phỏng vấn hoặc đã nhận offer khi requisition bị hủy thì được xử lý và thông báo thế nào.
<!-- DOCX_P0314 -->
Fields — Dialog đóng và hủy:
<!-- DOCX_TABLE_018 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã requisition | Chuỗi | Hiển thị | ER sắp đóng hoặc hủy |
| 2 | Hành động | Dropdown | Có | Đóng (hoàn thành), Tạm dừng, Hủy (dừng nhu cầu) |
| 3 | Lý do | Dropdown + Text | Có | Chọn từ danh mục và ghi chi tiết, tối đa 1000 ký tự |
| 4 | Headcount đã tuyển | Số nguyên | Hiển thị | Đối chiếu trước khi đóng |
| 5 | Posting đang mở | Danh sách | Tự động | Liệt kê để xác nhận đóng cùng |
| 6 | Candidate đang active | Danh sách | Tự động | Liệt kê để xác nhận xử lý pipeline |
| 7 | Offer đang dở | Danh sách | Tự động | Cảnh báo các offer chưa có phản hồi cuối |
| 8 | Xác nhận đã thông báo | Checkbox | Có | HR xác nhận đã có phương án thông báo ứng viên |
| 9 | Người thực hiện | Reference | Tự động | Lưu để audit |
| 10 | Thời điểm | Ngày giờ | Tự động | Ghi nhận thời điểm đóng hoặc hủy |
<!-- DOCX_P0315 -->
Workflow: HR Manager quyết định, không cần duyệt thêm trừ khi policy yêu cầu Management xác nhận hủy.
<!-- DOCX_P0316 -->
Ràng buộc chính: đóng hoặc hủy luôn có lý do. Posting đang mở phải được đóng cùng. Candidate đang active không được bỏ lửng mà phải chuyển trạng thái và thông báo.
<!-- DOCX_P0317 -->
### Clone và mở lại requisition
<!-- DOCX_P0318 -->
Giải thích: Khi có nhu cầu tương tự (tuyển thêm đợt mới, mở lại requisition đã đóng, tuyển gộp nhiều headcount), HR hoặc Line Manager clone ER cũ thành ER mới thay vì nhập lại từ đầu. ER mới có mã mới và chạy lại toàn bộ luồng duyệt.
<!-- DOCX_P0319 -->
Mô tả
<!-- DOCX_P0320 -->
Actor: Line Manager, HR Recruiter
<!-- DOCX_P0321 -->
Trigger: Cần tuyển thêm cho cùng position, mở lại requisition đã đóng hoặc hủy, tạo requisition gộp (evergreen).
<!-- DOCX_P0322 -->
Điều kiện trước: ER nguồn đã tồn tại. Người clone có quyền tạo ER.
<!-- DOCX_P0323 -->
Luồng chính:
<!-- DOCX_P0324 -->
Mở ER nguồn, chọn Clone hoặc Reopen.
<!-- DOCX_P0325 -->
Hệ thống tạo ER mới, copy nội dung (công ty, đơn vị, position, JD, hiring manager, recruiter).
<!-- DOCX_P0326 -->
Sinh mã requisition mới, trạng thái về Draft.
<!-- DOCX_P0327 -->
Người tạo chỉnh headcount, ngày mong muốn, JD cho đợt mới.
<!-- DOCX_P0328 -->
Lưu liên kết ER mới tới ER nguồn để đối chiếu lịch sử.
<!-- DOCX_P0329 -->
Submit và chạy lại toàn bộ chuỗi duyệt từ đầu.
<!-- DOCX_P0330 -->
Pipeline candidate của ER cũ không tự chuyển sang ER mới, HR chọn tay candidate nào được mang sang.
<!-- DOCX_P0331 -->
Điều kiện sau: ER mới độc lập, ER cũ giữ nguyên lịch sử.
<!-- DOCX_P0332 -->
Ngoại lệ: ER nguồn ở trạng thái đang duyệt thì cảnh báo không nên clone để tránh nhầm. Position của ER nguồn đã bị khóa thì chặn clone và yêu cầu chọn position khác.
<!-- DOCX_P0333 -->
Ghi chú — cần khách hàng xác nhận: mã job và requisition sinh theo quy tắc company, năm và loại nào, khi clone hoặc mở lại thì dùng mã và headcount mới hay giữ cũ, và pipeline candidate của requisition cũ có được mang sang requisition mới hay phải ứng tuyển lại từ đầu.
<!-- DOCX_P0334 -->
Fields — Dialog clone:
<!-- DOCX_TABLE_019 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | ER nguồn | Reference | Hiển thị | ER được clone, giữ nguyên không đổi |
| 2 | Mã ER mới | Chuỗi | Tự động | Sinh mới theo quy tắc mã requisition |
| 3 | Nội dung copy | Danh sách | Tự động | Liệt kê các mục được copy sang |
| 4 | Headcount đợt mới | Số nguyên | Có | Nhập lại, kiểm tra còn trống |
| 5 | Ngày mong muốn mới | Ngày | Có | Cập nhật cho đợt mới |
| 6 | JD đợt mới | Rich text | Có | Copy từ bản cũ, được sửa |
| 7 | Liên kết bản nguồn | Reference | Tự động | Lưu để đối chiếu lịch sử |
| 8 | Mang candidate sang | Danh sách | Không | HR tick chọn candidate được mang sang đợt mới |
| 9 | Người clone | Reference | Tự động | Lưu để audit |
| 10 | Lý do clone | Text | Có | Ghi rõ tuyển thêm, mở lại hay gộp đợt |
<!-- DOCX_P0335 -->
Workflow: ER mới chạy lại toàn bộ chuỗi duyệt tại Mục 3.4 từ Draft.
<!-- DOCX_P0336 -->
Ràng buộc chính: clone luôn sinh mã mới, không dùng lại mã cũ. ER mới độc lập hoàn toàn về duyệt và posting. Lịch sử ER nguồn không bao giờ bị sửa.
<!-- DOCX_P0337 -->
### Thư viện JD dùng chung
<!-- DOCX_P0338 -->
Giải thích:
<!-- DOCX_P0339 -->
Giải thích: Thư viện mô tả công việc (JD library) dùng chung cho toàn công ty, HR gắn JD mẫu vào ER thay vì soạn tay từng lần. Mỗi JD mẫu gắn với position và company, có version và ngày hiệu lực để ER luôn dùng bản mới nhất đã duyệt.
<!-- DOCX_P0340 -->
Mô tả
<!-- DOCX_P0341 -->
Actor: HR Manager (quản lý và duyệt), HR Recruiter (soạn và cập nhật), Line Manager (chọn JD mẫu khi tạo ER)
<!-- DOCX_P0342 -->
Trigger: Cần tạo mới hoặc cập nhật JD mẫu theo position, hoặc Line Manager tạo ER cần gắn JD mẫu thay vì soạn tay.
<!-- DOCX_P0343 -->
Điều kiện trước: Danh mục position và company đã có. Người quản lý có quyền quản lý thư viện JD.
<!-- DOCX_P0344 -->
Luồng chính:
<!-- DOCX_P0345 -->
HR mở thư viện JD, lọc theo position, company và trạng thái hiệu lực.
<!-- DOCX_P0346 -->
Tạo JD mẫu mới hoặc mở JD mẫu hiện có để cập nhật theo policy mới.
<!-- DOCX_P0347 -->
Nhập mã JD, tên JD, position áp dụng, company, version, ngày hiệu lực và nội dung JD.
<!-- DOCX_P0348 -->
Đính kèm file JD mẫu nếu có, chốt phiên bản và trình HR Manager duyệt.
<!-- DOCX_P0349 -->
HR Manager duyệt JD mẫu, JD mẫu đã duyệt chuyển sang trạng thái hiệu lực.
<!-- DOCX_P0350 -->
Line Manager tạo ER chọn JD mẫu từ thư viện, hệ thống copy nội dung vào ER và giữ link tới version đã dùng.
<!-- DOCX_P0351 -->
Khi policy đổi, HR tạo version JD mẫu mới, ER cũ giữ nguyên bản đã dùng, ER mới dùng bản mới nhất.
<!-- DOCX_P0352 -->
Điều kiện sau: Thư viện JD luôn có bản hiệu lực cho từng position và company, ER gắn đúng version đã duyệt.
<!-- DOCX_P0353 -->
Ngoại lệ: Position chưa có JD mẫu thì Line Manager soạn tay và HR bổ sung vào thư viện sau. JD mẫu hết hiệu lực thì chặn chọn cho ER mới và hướng dẫn dùng bản thay thế.
<!-- DOCX_P0354 -->
Ghi chú (bổ sung V2) — Cần khách hàng xác nhận ai duyệt JD mẫu, version tăng khi nào, và migrate JD library cũ thì giữ nguyên hay chuẩn hóa theo template mới.
<!-- DOCX_P0355 -->
Fields — Màn hình thư viện JD:
<!-- DOCX_TABLE_020 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mã JD | Chuỗi | Có | Mã duy nhất của JD mẫu, không trùng, không sửa sau khi đã dùng cho ER |
| 2 | Tên JD | Chuỗi | Có | Tên JD mẫu, tối đa 200 ký tự |
| 3 | Position áp dụng | Dropdown | Có | Position dùng JD mẫu này, lấy từ danh mục position |
| 4 | Company | Dropdown | Có | Công ty sở hữu JD mẫu |
| 5 | Version | Số | Tự động | Bắt đầu từ 1, tăng mỗi lần cập nhật và duyệt lại |
| 6 | Ngày hiệu lực | Ngày | Có | Ngày JD mẫu bắt đầu được dùng cho ER mới |
| 7 | Trạng thái | Enum | Tự động | Draft, Hiệu lực, Hết hiệu lực |
| 8 | Nội dung JD | Rich text | Có | Mô tả công việc, yêu cầu, quyền lợi theo template |
| 9 | File đính kèm | File | Không | File JD mẫu, quét an toàn trước khi lưu |
| 10 | Người tạo | Reference | Tự động | Lưu người tạo để audit |
| 11 | Người duyệt | Reference | Có | HR Manager duyệt trước khi hiệu lực |
| 12 | Liên kết ER | Danh sách | Tự động | Các ER đã dùng version này để truy vết |
<!-- DOCX_P0356 -->
Workflow:
<!-- DOCX_P0357 -->
Workflow: HR soạn và cập nhật JD mẫu, HR Manager duyệt thì JD mẫu chuyển sang hiệu lực. Line Manager chọn JD mẫu khi tạo ER, không cần duyệt thêm ở bước chọn.
<!-- DOCX_P0358 -->
Ràng buộc chính:
<!-- DOCX_P0359 -->
Ràng buộc chính: mỗi JD mẫu gắn đúng một position và company, version bất biến sau duyệt. ER giữ nguyên version đã dùng, không chạy theo bản mới. Migrate JD library cũ từ hệ thống iHRp giữ lịch sử version, chuẩn hóa theo template mới khi policy đổi.
<!-- DOCX_P0360 -->
## Business Rules
<!-- DOCX_TABLE_021 -->
| Rule | Chi tiết |
| --- | --- |
| Gắn position | Mỗi recruitment gắn với đúng một position xác định trong danh mục do HR quản lý |
| Soạn JD trên form | JD được soạn trực tiếp trên form ER bằng trình soạn thảo, hỗ trợ nạp từ template theo position |
| Submit kèm CC | Submit ER tới HR Manager, đồng thời CC cho HR theo danh sách cấu hình, thiếu CC thì chặn submit |
| Chuẩn bị IOM | HR review đạt thì chuẩn bị ER IOM, IOM chốt phiên bản và đính kèm ER cùng JD |
| Thứ tự duyệt IOM | IOM đi qua DGM trước rồi tới GM, GM duyệt là Final Approve, không được bỏ cấp |
| Đăng tin sau duyệt | Chỉ ER và IOM đã Approved mới được đăng Job Ad và gửi email toàn staff |
| Hiệu lực posting | Internet user chỉ được submit form và attach CV vào recruitment còn trong thời gian hiệu lực |
| Bản public sạch mật | Tin public không chứa salary range nội bộ và các field mật chưa được phép công khai |
| Version bất biến | ER, IOM, JD và tin đã public giữ nguyên phiên bản làm bằng chứng, sửa là tạo version mới |
| Headcount validation | Kiểm tra headcount còn trống tại lúc tạo, submit và duyệt, vượt thì chặn kèm hướng dẫn bổ sung định biên |
| Giữ chỗ headcount | Headcount được giữ chỗ theo quy tắc đã chốt, hủy hoặc hết hạn requisition thì giải phóng |
| Expiry tự động | Job quét posting hết hạn và tự chuyển Expired, dừng nhận hồ sơ mới ngay khi hết hạn |
| Đóng kèm pipeline | Đóng hoặc hủy requisition phải xử lý dứt điểm posting đang mở và candidate đang active, luôn có lý do |
| Mở lại là đợt mới | Mở lại requisition là tạo đợt Open mới với ngày hiệu lực mới, không sửa ngày cũ |
| Clone sinh mã mới | Clone luôn sinh mã requisition mới và chạy lại toàn bộ chuỗi duyệt từ đầu |
| Consent bắt buộc | Hồ sơ public thiếu consent thì không được tạo candidate record |
| Upload an toàn | File CV phải qua quét an toàn trước khi lưu, file lỗi thì chặn và yêu cầu nộp lại |
| Người chuẩn bị không tự duyệt | Người chuẩn bị ER hoặc IOM không được tự duyệt ở bước của mình |
| Audit đầy đủ | Mọi tạo, sửa, submit, duyệt, từ chối, trả về, đăng, đóng, hủy, clone đều ghi người và thời điểm |
| Salary range version | Thay range sau duyệt phải reapprove, ai được xem range theo phân quyền tại 2.3 |
| Sửa sau duyệt | ER đã có candidate thì field nào được sửa không cần reapproval chờ xác nhận, đổi position, openings, range, criteria thì tạo version và thông báo |
| SLA và escalate | Thời hạn duyệt từng cấp và cơ chế escalate khi quá hạn chờ xác nhận theo cấu hình |
| Dashboard tuyển dụng | Chỉ số time-to-approve, time-to-post, aging, fill rate chờ chốt danh mục và công thức tính |
<!-- DOCX_P0361 -->
Ghi chú — cần khách hàng xác nhận: toàn bộ các điểm còn mở trong bảng rules gồm giữ chỗ headcount từ mốc nào, danh mục kênh posting ngoài website và email, quy tắc late application, field được sửa sau duyệt không cần reapproval, công thức dashboard và sla, cùng golden cases gồm thay thế chưa có termination, tuyển gộp nhiều headcount, budget reject, posting lỗi, đổi criteria giữa pipeline, tuyển thiếu một phần và đóng rồi mở lại với kết quả mong đợi của từng case.
<!-- DOCX_P0362 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_022 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Submit ER | HR Manager | HR (đội recruiter) và Line Manager (người submit) |
| HR trả về để sửa | Line Manager | HR Recruiter phụ trách |
| HR chuẩn bị xong IOM | DGM | HR Manager và Line Manager |
| DGM duyệt IOM | GM | HR Manager, HR Recruiter, Line Manager |
| DGM từ chối hoặc trả về | HR Manager | HR Recruiter và Line Manager |
| GM Final Approve | HR Manager | HR Recruiter, Line Manager, DGM |
| GM từ chối | HR Manager | HR Recruiter, Line Manager, DGM |
| Đăng Job Ad | Toàn bộ staff | HR Manager và Line Manager |
| Posting sắp hết hạn | HR Recruiter | HR Manager |
| Posting hết hạn | HR Recruiter | HR Manager và Line Manager |
| Đóng hoặc Hủy requisition | Line Manager | HR Recruiter, HR Manager |
| Mở lại requisition | Line Manager | HR Recruiter, HR Manager |
| Làm đơn hộ (nếu có) | Người được làm hộ | Người tạo thực tế |
<!-- DOCX_P0363 -->
## Báo cáo
<!-- DOCX_TABLE_023 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Danh sách ER theo trạng thái | HR, Line Manager (đơn vị mình), Management | Mã, position, headcount, trạng thái, người phụ trách, ngày chờ |
| 2 | Báo cáo posting | HR | Tin theo kênh, trạng thái, ngày hiệu lực, số hồ sơ đã nhận |
| 3 | Báo cáo SLA duyệt | HR Manager, Management | Thời gian chờ từng cấp, hồ sơ quá hạn, người đang giữ |
| 4 | Báo cáo fill rate | HR Manager, Management | Headcount yêu cầu, đã tuyển, còn thiếu theo position và đợt |
| 5 | Xuất ER và IOM PDF | Theo quyền xem | File PDF theo mẫu đã chốt tại 3.5.10 |
<!-- DOCX_P0364 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_024 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Template JD | HR Manager | Mẫu JD theo position, có version và ngày hiệu lực |
| 2 | Template IOM | HR Manager | Mẫu văn bản trình nội bộ, có version theo company và loại tuyển dụng |
| 3 | Template Job Ad | HR Manager | Mẫu tin đăng public đã loại bỏ field mật |
| 4 | Danh mục Position | HR | Thêm, sửa, khóa position, định biên, grade, hiệu lực |
| 5 | Quy tắc headcount | HR Manager | Mốc giữ chỗ, quy tắc giải phóng, xử lý tuyển thay thế |
| 6 | Kênh posting | HR Manager | Danh sách kênh, ai được publish và unpublish |
| 7 | Job expiry | Admin | Tần suất job quét, số ngày báo trước khi hết hạn |
| 8 | Chống abuse public form | Admin | Mã xác nhận, giới hạn tần suất, định dạng và dung lượng file |
| 9 | Ma trận email | HR Manager | Người nhận To và CC cho từng sự kiện tại 3.7 |
<!-- DOCX_P0365 -->
## Phụ thuộc
<!-- DOCX_P0366 -->
Workflow approval, notification, attachment và sinh PDF (M01 dùng chung). Organization, position và schema onboarding employee (M02 dùng chung). Bảo mật và riêng tư form công khai, chống abuse, upload an toàn (M07 dùng chung). Danh mục tổ chức và định biên để validation headcount. Kho tài liệu lưu ER, IOM, JD và PDF đã xuất. Audit trail cho mọi hành động trên requisition và posting.
<!-- DOCX_P0367 -->
# M03.02 — CV & Candidate
<!-- DOCX_P0368 -->
## Mục đích
<!-- DOCX_P0369 -->
Quản lý toàn bộ hồ sơ candidate từ lúc CV được thu thập cho tới khi candidate rời pipeline hoặc trúng tuyển đi tiếp sang selection và offer. Cụ thể gồm tạo candidate record gắn theo vacancy với thông tin tối thiểu (tên, email, background, kinh nghiệm gồm vị trí, thời gian làm việc, công ty cũ và lĩnh vực của công ty cũ), upload CV và nhiều attachment, gắn tags, chuyển trạng thái pipeline, lưu kho candidate toàn diện (thông tin cá nhân, liên hệ, học vấn, kinh nghiệm, CV, chứng chỉ, lương mong muốn, lương hiện tại, notice period, nguồn tuyển dụng, lịch sử phỏng vấn, kết quả đánh giá), tìm kiếm và lọc đa chiều cùng talent pool, phát hiện trùng và gộp hồ sơ giữ nguyên lịch sử, ghi nhận consent và thực hiện retention với ẩn danh hoặc xóa theo pháp lý, phân quyền chặt dữ liệu lương và đánh giá, quản lý lịch sử phỏng vấn và đánh giá theo quyền, export candidate có kiểm soát, và gửi email liên hệ ứng viên có log đầy đủ.
<!-- DOCX_P0370 -->
Quy tắc then chốt: mỗi candidate record thuộc một recruitment (vacancy) cụ thể. Dữ liệu lương và đánh giá là dữ liệu hạn chế, không hiển thị cho toàn bộ interviewer. Mọi CV thu qua cổng công khai đều phải có consent và qua quét an toàn.
<!-- DOCX_P0371 -->
## Actors
<!-- DOCX_P0372 -->
Candidate (cung cấp thông tin và CV), HR Recruiter (tạo và chăm sóc hồ sơ, sàng lọc, gắn tags, chuyển trạng thái), HR Manager (giám sát, duyệt ngoại lệ merge và xóa), Interviewer (xem hồ sơ được phân quyền và ghi nhận xét), Line Manager (xem candidate của vacancy mình), cùng các hệ thống M01 (attachment, notification), M02 (organization, position), M07 (bảo mật, riêng tư, quét file) — xem Mục 2.1.
<!-- DOCX_P0373 -->
## Sơ đồ Workflow
<!-- DOCX_P0374 -->
![Embedded DOCX image image2.png](assets-v2/image2.png)
<!-- DOCX_P0375 -->
Luồng CV tới candidate pipeline
<!-- DOCX_P0376 -->
## Pipeline candidate
<!-- DOCX_P0377 -->
Pipeline chuẩn của candidate trong một vacancy:
<!-- DOCX_TABLE_025 -->
| Trạng thái | Ý nghĩa |
| --- | --- |
| New | Hồ sơ vừa tạo (từ cổng public, nhập tay, import, agency), chờ sàng lọc |
| Screening | HR đang sàng lọc hồ sơ |
| Shortlisted | Đạt sàng lọc, đưa vào danh sách ngắn đi tiếp phỏng vấn |
| Interviewing | Đang tham gia các vòng phỏng vấn và đánh giá |
| Offered | Đã gửi offer, chờ phản hồi (chi tiết tại M03.03) |
| Accepted | Candidate chấp nhận, đi tiếp health check và pre-employment |
| Rejected | Bị loại ở một bước, kèm lý do |
| Expired | Hết hiệu lực (posting đóng, offer hết hạn) mà chưa có quyết định cuối |
| Withdrawn | Candidate tự rút hồ sơ |
| On-hold | Tạm giữ (requisition tạm dừng), có thể kích hoạt lại |
| Hired | Đã hand-off thành employee |
| Blacklisted | Không đủ điều kiện tuyển lại, có thời hạn và quyền override |
<!-- DOCX_P0378 -->
Chuyển trạng thái tiến chỉ đi theo luồng cho phép, mỗi lần chuyển đều bắt buộc hoặc tùy chọn lý do theo cấu hình.
<!-- DOCX_P0379 -->
Từ chối ở bất kỳ bước nào cũng phải có lý do. Lý do nội bộ và lý do gửi candidate được tách riêng.
<!-- DOCX_P0380 -->
Candidate Withdrawn hoặc hết consent thì dừng mọi liên hệ và xử lý theo quy tắc retention.
<!-- DOCX_P0381 -->
## Use Cases
<!-- DOCX_P0382 -->
13 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung 1 màn hình hồ sơ candidate, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_026 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Tạo candidate record theo vacancy (4.5.1) · Lưu store candidate (4.5.5) | Form hồ sơ candidate (nhiều tab thông tin) |
| Upload CV và multiple attachments (4.5.2) | Tab đính kèm trên form hồ sơ candidate |
| Quản lý tags (4.5.3) · Chuyển trạng thái pipeline (4.5.4) | Thanh pipeline và tags trên form hồ sơ candidate |
| Tìm kiếm, filter và talent pool (4.5.6) | Màn hình tìm kiếm candidate |
| Duplicate detection và merge (4.5.7) | Màn hình xử lý trùng (HR) |
| Consent, retention, anonymization và xóa (4.5.8) | Tab consent và privacy + job nền retention |
| Phân quyền salary và assessment (4.5.9) · Lịch sử interview và assessment (4.5.10) | Tab lương, phỏng vấn, đánh giá (ẩn hiện theo quyền) |
| Export candidate (4.5.11) | Nút trên màn hình tìm kiếm và chi tiết |
| Gửi email liên hệ (4.5.12) | Hệ thống — không có màn hình (log xem trên hồ sơ) |
| Source attribution và agency ownership (4.5.13) | Tab nguồn trên form hồ sơ candidate |
<!-- DOCX_P0383 -->
→ 5 màn hình tổng cộng (HR 4 · Interviewer dùng chung form hồ sơ 1) + 1 use case hệ thống nền.
<!-- DOCX_P0384 -->
### Tạo candidate record theo vacancy
<!-- DOCX_P0385 -->
Giải thích: Tạo hồ sơ candidate gắn với một recruitment (vacancy) cụ thể từ CV thu qua cổng public, nhập tay, import hoặc agency gửi. Đây là điểm vào pipeline, hồ sơ tạo ra ở trạng thái New chờ sàng lọc.
<!-- DOCX_P0386 -->
Mô tả
<!-- DOCX_P0387 -->
Actor: HR Recruiter (tạo tay và import), Hệ thống (tự tạo từ cổng public), Agency (gửi qua kênh đã chốt)
<!-- DOCX_P0388 -->
Trigger: Có CV mới cần đưa vào vacancy đang Open.
<!-- DOCX_P0389 -->
Điều kiện trước: Vacancy còn trong thời gian hiệu lực (đối với hồ sơ public). Người tạo có quyền thêm candidate vào vacancy.
<!-- DOCX_P0390 -->
Luồng chính:
<!-- DOCX_P0391 -->
Chọn vacancy đích (recruitment đang Open) để gắn hồ sơ.
<!-- DOCX_P0392 -->
2. Nhập thông tin tối thiểu gồm họ tên, email, background tóm tắt.
<!-- DOCX_P0393 -->
3. Nhập kinh nghiệm gồm vị trí từng làm, thời gian làm việc, công ty cũ, lĩnh vực của công ty cũ.
<!-- DOCX_P0394 -->
4. Đính kèm CV (chi tiết tại 4.5.2) và ghi nguồn tuyển dụng.
<!-- DOCX_P0395 -->
5. Hệ thống kiểm tra trùng lặp sơ bộ theo email và điện thoại (chi tiết tại 4.5.7).
<!-- DOCX_P0396 -->
6. Ghi nhận consent (bắt buộc với hồ sơ public, chi tiết tại 4.5.8).
<!-- DOCX_P0397 -->
7. Lưu hồ sơ ở trạng thái New, gắn vào pipeline của vacancy.
<!-- DOCX_P0398 -->
Điều kiện sau: Hồ sơ xuất hiện trong danh sách New của vacancy, chờ sàng lọc.
<!-- DOCX_P0399 -->
• Ngoại lệ: Vacancy đã đóng hoặc hết hạn thì chặn tạo từ cổng public, tạo tay phải có lý do và quyền đặc biệt. Phát hiện trùng chắc chắn thì cảnh báo và đề xuất gộp thay vì tạo mới.
<!-- DOCX_P0400 -->
Ghi chú — cần khách hàng xác nhận: hồ sơ candidate dùng chung qua nhiều vacancy hay mỗi lần ứng tuyển tách record hoàn toàn, một candidate có được apply nhiều requisition đồng thời không và trạng thái, feedback, offer được tách theo từng application thế nào cùng quy tắc chống hai offer và trùng liên hệ.
<!-- DOCX_P0401 -->
Fields — Form tạo candidate:
<!-- DOCX_TABLE_027 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate ID | Chuỗi | Tự động | Mã hồ sơ duy nhất, sinh khi lưu lần đầu |
| 2 | Vacancy | Reference | Có | Recruitment gắn hồ sơ, chỉ chọn vacancy đang Open (trừ quyền đặc biệt) |
| 3 | Họ và tên | Chuỗi | Có | Tối đa 100 ký tự |
| 4 | Email | Email | Có | Đúng định dạng, dùng kiểm tra trùng và liên hệ |
| 5 | Điện thoại | Chuỗi | Có | Dùng kiểm tra trùng và liên hệ |
| 6 | Background tóm tắt | Text | Có | Tối đa 2000 ký tự |
| 7 | Kinh nghiệm (vị trí) | Chuỗi | Có | Từng dòng kinh nghiệm: vị trí đã làm |
| 8 | Kinh nghiệm (thời gian) | Chuỗi | Có | Thời gian làm việc từng đoạn, ghi rõ từ tháng năm nào tới tháng năm nào |
| 9 | Công ty cũ | Chuỗi | Có | Tên công ty cũ từng đoạn kinh nghiệm |
| 10 | Lĩnh vực công ty cũ | Chuỗi | Có | Lĩnh vực hoạt động của công ty cũ |
| 11 | CV | File | Có | File CV chính, quét an toàn trước khi lưu |
| 12 | Nguồn tuyển dụng | Dropdown | Có | Chọn từ taxonomy nguồn đã chốt |
| 13 | Consent | Checkbox + Version | Có | Bắt buộc với hồ sơ public, ghi phiên bản và thời điểm |
| 14 | Trạng thái | Enum | Tự động | Luôn là New khi tạo |
| 15 | Người tạo | Reference | Tự động | HR, hệ thống (public), agency gửi |
| 16 | Ngày tạo | Ngày giờ | Tự động | Ghi nhận để tính aging hồ sơ |
<!-- DOCX_P0402 -->
Workflow: Không cần duyệt khi tạo — hồ sơ vào trạng thái New chờ sàng lọc.
<!-- DOCX_P0403 -->
Ràng buộc chính: mỗi record thuộc một vacancy cụ thể. Thông tin tối thiểu (tên, email, background, kinh nghiệm gồm vị trí, thời gian, công ty cũ, lĩnh vực) là bắt buộc. Vacancy hết hiệu lực thì cổng public không tạo hồ sơ mới.
<!-- DOCX_P0404 -->
### Upload CV và multiple attachments
<!-- DOCX_P0405 -->
Giải thích: Đính kèm CV chính và nhiều file bổ sung (chứng chỉ, bằng cấp, thư giới thiệu) vào hồ sơ candidate. Mọi file đều qua quét an toàn trước khi lưu vì CV đến từ Internet và nhiều nguồn ngoài.
<!-- DOCX_P0406 -->
Mô tả
<!-- DOCX_P0407 -->
Actor: HR Recruiter, Candidate (qua cổng public), Agency (qua kênh đã chốt)
<!-- DOCX_P0408 -->
Trigger: Cần bổ sung CV hoặc tài liệu cho hồ sơ candidate.
<!-- DOCX_P0409 -->
Điều kiện trước: Hồ sơ candidate đã tồn tại. Người upload có quyền sửa hồ sơ.
<!-- DOCX_P0410 -->
Luồng chính:
<!-- DOCX_P0411 -->
Mở tab đính kèm của hồ sơ candidate.
<!-- DOCX_P0412 -->
Chọn file CV chính (khi tạo mới) hoặc thêm file bổ sung (khi cập nhật).
<!-- DOCX_P0413 -->
Hệ thống kiểm tra định dạng và dung lượng theo cấu hình.
<!-- DOCX_P0414 -->
Hệ thống quét mã độc và file mã hóa, file sạch mới được lưu.
<!-- DOCX_P0415 -->
Gắn loại tài liệu cho từng file (CV, bằng, chứng chỉ, thư giới thiệu, khác).
<!-- DOCX_P0416 -->
File CV mới thay thế thì bản cũ giữ lại trong lịch sử version.
<!-- DOCX_P0417 -->
Ghi audit ai upload, lúc nào, file nào.
<!-- DOCX_P0418 -->
Điều kiện sau: File nằm trong kho đính kèm của hồ sơ, mở xem và tải về theo quyền.
<!-- DOCX_P0419 -->
Ngoại lệ: File nhiễm mã độc thì chặn, log lại và báo cho HR. File mã hóa không mở được thì yêu cầu nộp bản không mã hóa. Vượt số file tối đa thì chặn và yêu cầu gộp hoặc thay thế.
<!-- DOCX_P0420 -->
Ghi chú — cần khách hàng xác nhận: danh mục định dạng file và dung lượng tối đa cho từng loại, file mã hóa và file quét lỗi được xử lý thế nào, hệ thống có bóc tách thông tin tự động từ cv không và field nào độ tin cậy thấp thì đánh dấu review tay ra sao.
<!-- DOCX_P0421 -->
Fields — Tab đính kèm:
<!-- DOCX_TABLE_028 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Loại tài liệu | Dropdown | Có | CV, bằng cấp, chứng chỉ, thư giới thiệu, khác |
| 2 | File | File | Có | Định dạng và dung lượng theo cấu hình |
| 3 | CV chính | Checkbox | Có | Mỗi hồ sơ có đúng một CV chính tại một thời điểm |
| 4 | Version | Số | Tự động | Tăng mỗi lần thay CV chính, bản cũ giữ lại |
| 5 | Kết quả quét | Enum | Tự động | Clean, Infected, Encrypted, Failed — chỉ Clean được lưu |
| 6 | Người upload | Reference | Tự động | Lưu để audit |
| 7 | Thời điểm upload | Ngày giờ | Tự động | Ghi nhận để đối chiếu |
| 8 | Ghi chú file | Text | Không | Mô tả ngắn về file, tối đa 300 ký tự |
| 9 | Quyền xem | Hiển thị | Tự động | File lương và y tế chỉ người có quyền mới thấy |
| 10 | Trạng thái | Enum | Tự động | Active, Replaced, Deleted (xóa logic, giữ audit) |
<!-- DOCX_P0422 -->
Workflow: Không cần duyệt — upload đạt kiểm tra thì lưu ngay.
<!-- DOCX_P0423 -->
Ràng buộc chính: chỉ file sạch mới được lưu. CV chính luôn có đúng một bản active, bản cũ giữ lịch sử. Xóa file là xóa logic, giữ audit.
<!-- DOCX_P0424 -->
### Quản lý tags
<!-- DOCX_P0425 -->
Giải thích: HR gắn tags cho candidate (kỹ năng, vị trí phù hợp, nguồn, mức độ ưu tiên) để lọc nhanh và gom nhóm talent pool. Tags giúp tìm lại ứng viên tốt cho vacancy sau mà không phải đọc lại từng CV.
<!-- DOCX_P0426 -->
Mô tả
<!-- DOCX_P0427 -->
Actor: HR Recruiter
<!-- DOCX_P0428 -->
Trigger: Cần đánh dấu đặc điểm candidate khi sàng lọc hoặc khi gom talent pool.
<!-- DOCX_P0429 -->
Điều kiện trước: Hồ sơ candidate đã tồn tại. Người gắn có quyền sửa hồ sơ.
<!-- DOCX_P0430 -->
Luồng chính:
<!-- DOCX_P0431 -->
Mở hồ sơ candidate, xem tags hiện tại.
<!-- DOCX_P0432 -->
Thêm tags từ danh mục chuẩn (kỹ năng, vị trí, khu vực, availability).
<!-- DOCX_P0433 -->
Tạo tags tự do khi danh mục chưa có (nếu được phép).
<!-- DOCX_P0434 -->
Gỡ tags không còn đúng.
<!-- DOCX_P0435 -->
Dùng tags để lọc ở màn hình tìm kiếm và gom talent pool.
<!-- DOCX_P0436 -->
Mọi thay đổi tags đều ghi audit.
<!-- DOCX_P0437 -->
Điều kiện sau: Tags phản ánh đúng đặc điểm hiện tại của candidate.
<!-- DOCX_P0438 -->
Ngoại lệ: Tags bị khóa danh mục thì chỉ được chọn, không được tạo tự do. Tags nhạy cảm (sức khỏe, chính trị) bị cấm theo cấu hình.
<!-- DOCX_P0439 -->
Fields — Quản lý tags:
<!-- DOCX_TABLE_029 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Tags hiện tại | Danh sách | Hiển thị | Các tags đang gắn, bấm để gỡ |
| 2 | Thêm từ danh mục | Dropdown | Không | Chọn từ taxonomy tags đã chốt |
| 3 | Tags tự do | Chuỗi | Không | Chỉ khi được phép tạo tự do, tối đa 50 ký tự mỗi tags |
| 4 | Nhóm tags | Dropdown | Không | Kỹ năng, vị trí, khu vực, availability, nguồn, ưu tiên |
| 5 | Người gắn | Reference | Tự động | Lưu để audit |
| 6 | Thời điểm gắn | Ngày giờ | Tự động | Ghi nhận để đối chiếu |
| 7 | Lý do gỡ | Text | Theo trường hợp | Ghi khi gỡ tags quan trọng |
| 8 | Tags cấm | Hiển thị | Tự động | Danh sách tags nhạy cảm bị chặn |
| 9 | Số tags tối đa | Số nguyên | Tự động | Giới hạn theo cấu hình để tránh lạm dụng |
| 10 | Lịch sử tags | Danh sách | Tự động | Mọi lần gắn và gỡ kèm người và thời điểm |
<!-- DOCX_P0440 -->
Workflow: Không cần duyệt — gắn và gỡ có hiệu lực ngay.
<!-- DOCX_P0441 -->
Ràng buộc chính: tags tuân thủ taxonomy đã chốt, tags nhạy cảm bị cấm. Thay đổi tags ghi audit đầy đủ.
<!-- DOCX_P0442 -->
### Chuyển trạng thái pipeline
<!-- DOCX_P0443 -->
Giải thích: HR chuyển candidate qua các bước pipeline (New, Screening, Shortlisted, Interviewing, Offered, Accepted, Rejected, Expired, Withdrawn, On-hold, Hired, Blacklisted) kèm lý do. Mỗi lần chuyển là một quyết định có trách nhiệm nên đều được ghi lại.
<!-- DOCX_P0444 -->
Mô tả
<!-- DOCX_P0445 -->
Actor: HR Recruiter (chuyển), HR Manager (duyệt ngoại lệ như blacklist)
<!-- DOCX_P0446 -->
Trigger: Xong một bước (sàng lọc, phỏng vấn, offer) hoặc có sự kiện (rút hồ sơ, hết hạn, tạm dừng).
<!-- DOCX_P0447 -->
Điều kiện trước: Hồ sơ ở trạng thái cho phép chuyển tới trạng thái đích theo pipeline tại 4.4.
<!-- DOCX_P0448 -->
•Luồng chính:
<!-- DOCX_P0449 -->
Mở hồ sơ, xem trạng thái hiện tại và các trạng thái đích được phép.
<!-- DOCX_P0450 -->
Chọn trạng thái đích.
<!-- DOCX_P0451 -->
Nhập lý do (bắt buộc với Rejected, Withdrawn, Blacklisted, On-hold).
<!-- DOCX_P0452 -->
Tách lý do nội bộ và lý do gửi candidate (nếu có gửi).
<!-- DOCX_P0453 -->
Xác nhận, hệ thống chuyển trạng thái và ghi lịch sử.
<!-- DOCX_P0454 -->
Gửi email cho candidate khi cấu hình yêu cầu (ví dụ thư cảm ơn khi bị loại).
<!-- DOCX_P0455 -->
Cập nhật đếm pipeline của vacancy.
<!-- DOCX_P0456 -->
Điều kiện sau: Hồ sơ ở trạng thái mới, lịch sử đầy đủ.
<!-- DOCX_P0457 -->
Ngoại lệ: Chuyển sai luồng thì hệ thống chặn và gợi ý trạng thái hợp lệ. Blacklist cần HR Manager xác nhận và có thời hạn, không phải vĩnh viễn mặc định.
<!-- DOCX_P0458 -->
Ghi chú — cần khách hàng xác nhận: pipeline chính xác gồm những trạng thái nào và đường chuyển nào được phép, lý do nào bắt buộc ở từng bước, trạng thái rút hồ sơ, không liên hệ, blacklist và loại trùng khác nhau thế nào về hiển thị lý do, thời hạn, khiếu nại và quyền override.
<!-- DOCX_P0459 -->
Fields — Dialog chuyển trạng thái:
<!-- DOCX_TABLE_030 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Trạng thái hiện tại | Enum | Hiển thị | Trạng thái trước khi chuyển |
| 2 | Trạng thái đích | Dropdown | Có | Chỉ liệt kê trạng thái được phép chuyển tới |
| 3 | Lý do nội bộ | Dropdown + Text | Theo trường hợp | Bắt buộc với Rejected, Withdrawn, Blacklisted, On-hold |
| 4 | Lý do gửi candidate | Text | Theo trường hợp | Soạn riêng, không lộ đánh giá nội bộ nhạy cảm |
| 5 | Thời hạn (blacklist, on-hold) | Ngày | Theo trường hợp | Bắt buộc với Blacklisted và On-hold |
| 6 | Người quyết định | Reference | Tự động | Lưu để audit |
| 7 | Thời điểm | Ngày giờ | Tự động | Ghi nhận để tính aging |
| 8 | Gửi email candidate | Checkbox | Không | Mặc định theo cấu hình từng trạng thái |
| 9 | Lịch sử trạng thái | Danh sách | Tự động | Toàn bộ lần chuyển kèm người, thời điểm, lý do |
| 10 | Cảnh báo tác động | Hiển thị | Tự động | Nhắc khi chuyển ảnh hưởng offer hoặc interview đang dở |
<!-- DOCX_P0460 -->
Workflow: Chuyển thường do HR Recruiter thực hiện. Blacklist cần HR Manager xác nhận.
<!-- DOCX_P0461 -->
Ràng buộc chính: chỉ chuyển theo luồng cho phép. Từ chối luôn có lý do. Lịch sử trạng thái không bao giờ bị xóa.
<!-- DOCX_P0462 -->
### Lưu store candidate toàn diện
<!-- DOCX_P0463 -->
Giải thích: Kho candidate lưu toàn bộ thông tin (cá nhân, liên hệ, học vấn, kinh nghiệm, CV, chứng chỉ, lương mong muốn, lương hiện tại, notice period, nguồn, lịch sử phỏng vấn, kết quả đánh giá) để HR, Line Manager và interviewer (theo quyền) có đủ dữ liệu quyết định mà không phải hỏi lại ứng viên nhiều lần.
<!-- DOCX_P0464 -->
Mô tả
<!-- DOCX_P0465 -->
Actor: HR Recruiter (nhập và cập nhật), Candidate (bổ sung qua email hoặc cổng), Hệ thống (tổng hợp lịch sử)
<!-- DOCX_P0466 -->
Trigger: Hồ sơ mới cần hoàn thiện, hoặc có thông tin mới (lương, notice period, chứng chỉ, kết quả phỏng vấn).
<!-- DOCX_P0467 -->
Điều kiện trước: Hồ sơ candidate đã tồn tại. Người sửa có quyền sửa nhóm field tương ứng (lương và đánh giá chỉ người có quyền).
<!-- DOCX_P0468 -->
Luồng chính:
<!-- DOCX_P0469 -->
Mở form hồ sơ, chọn tab cần cập nhật (cá nhân, liên hệ, học vấn, kinh nghiệm, lương, nguồn, phỏng vấn, đánh giá).
<!-- DOCX_P0470 -->
Nhập thông tin cá nhân (họ tên, ngày sinh, giới tính, quốc tịch, địa chỉ).
<!-- DOCX_P0471 -->
Nhập thông tin liên hệ (email, điện thoại, địa chỉ liên hệ, người liên hệ khẩn cấp).
<!-- DOCX_P0472 -->
Nhập học vấn (trường, chuyên ngành, bằng cấp, năm tốt nghiệp) và kinh nghiệm chi tiết.
<!-- DOCX_P0473 -->
Nhập lương mong muốn, lương hiện tại, notice period (chỉ người có quyền lương).
<!-- DOCX_P0474 -->
Ghi nguồn tuyển dụng và chi tiết agency hoặc người giới thiệu (nếu có).
<!-- DOCX_P0475 -->
Lịch sử phỏng vấn và đánh giá do hệ thống tổng hợp từ M03.03, không nhập tay.
<!-- DOCX_P0476 -->
Lưu, hệ thống kiểm tra field bắt buộc và định dạng, ghi audit thay đổi.
<!-- DOCX_P0477 -->
Điều kiện sau: Hồ sơ đầy đủ và đúng quyền xem từng nhóm field.
<!-- DOCX_P0478 -->
Ngoại lệ: Thiếu field bắt buộc thì chặn lưu và chỉ rõ dòng lỗi. Người không có quyền lương thì tab lương ẩn hoàn toàn, không chỉ ẩn giá trị.
<!-- DOCX_P0479 -->
Fields — Form store candidate:
<!-- DOCX_TABLE_031 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Họ và tên | Chuỗi | Có | Tối đa 100 ký tự |
| 2 | Ngày sinh | Ngày | Có | Không được là ngày tương lai |
| 3 | Giới tính và quốc tịch | Dropdown | Không | Theo danh mục chuẩn |
| 4 | Địa chỉ | Text | Không | Địa chỉ hiện tại, tối đa 500 ký tự |
| 5 | Email và điện thoại | Liên hệ | Có | Đúng định dạng, dùng liên hệ chính |
| 6 | Người liên hệ khẩn cấp | Chuỗi + Điện thoại | Không | Tên và số điện thoại |
| 7 | Học vấn | Grid | Có | Trường, chuyên ngành, bằng cấp, năm tốt nghiệp, nhiều dòng |
| 8 | Kinh nghiệm chi tiết | Grid | Có | Vị trí, thời gian, công ty, lĩnh vực công ty, mô tả ngắn |
| 9 | Lương mong muốn | Tiền tệ | Không | Chỉ người có quyền lương được nhập và xem |
| 10 | Lương hiện tại | Tiền tệ | Không | Chỉ người có quyền lương được nhập và xem |
| 11 | Notice period | Chuỗi | Không | Thời gian báo trước với công ty cũ |
| 12 | Nguồn tuyển dụng | Dropdown | Có | Theo taxonomy nguồn đã chốt |
| 13 | Lịch sử phỏng vấn | Tổng hợp | Tự động | Lấy từ M03.03, không nhập tay |
| 14 | Kết quả đánh giá | Tổng hợp | Tự động | Lấy từ M03.03, chỉ người có quyền mới thấy |
| 15 | Người cập nhật | Reference | Tự động | Lưu để audit từng lần sửa |
| 16 | Thời điểm cập nhật | Ngày giờ | Tự động | Ghi nhận lần sửa cuối |
<!-- DOCX_P0480 -->
Workflow: Không cần duyệt — lưu đạt kiểm tra thì có hiệu lực ngay.
<!-- DOCX_P0481 -->
Ràng buộc chính: field nhạy cảm (lương, đánh giá, y tế) ẩn theo quyền, không hiển thị mờ cho người không có quyền. Lịch sử phỏng vấn và đánh giá chỉ tổng hợp từ M03.03, cấm nhập tay để tránh lệch.
<!-- DOCX_P0482 -->
### Tìm kiếm, filter và talent pool
<!-- DOCX_P0483 -->
Giải thích: Tìm candidate theo từ khóa và filter đa chiều (vacancy, trạng thái, tags, kỹ năng, khu vực, nguồn, availability), lưu tập kết quả thành talent pool để dùng lại cho vacancy sau. Đây là công cụ giúp HR không bỏ sót ứng viên tốt đã từng nộp.
<!-- DOCX_P0484 -->
Mô tả
<!-- DOCX_P0485 -->
Actor: HR Recruiter, HR Manager, Line Manager (xem vacancy mình)
<!-- DOCX_P0486 -->
Trigger: Cần tìm ứng viên cho vacancy mới, hoặc gom nhóm ứng viên tiềm năng.
<!-- DOCX_P0487 -->
Điều kiện trước: Người tìm có quyền xem candidate. Talent pool chỉ dùng candidate còn consent và còn hiệu lực.
<!-- DOCX_P0488 -->
Luồng chính:
<!-- DOCX_P0489 -->
Mở màn hình tìm kiếm, nhập từ khóa (tên, email, kỹ năng, công ty cũ).
<!-- DOCX_P0490 -->
Áp filter theo vacancy, trạng thái, tags, nguồn, khu vực, availability.
<!-- DOCX_P0491 -->
Xem grid kết quả (tên, vacancy, trạng thái, tags, cập nhật cuối), bấm vào xem chi tiết.
<!-- DOCX_P0492 -->
Chọn nhiều candidate để thêm vào talent pool có sẵn hoặc tạo pool mới.
<!-- DOCX_P0493 -->
Đặt tên pool, mô tả, phạm vi dùng (dùng chung hay theo vacancy), hạn dùng.
<!-- DOCX_P0494 -->
Khi có vacancy mới, mở pool để liên hệ lại ứng viên còn consent.
<!-- DOCX_P0495 -->
Ứng viên hết consent hoặc quá hạn retention thì tự loại khỏi pool và báo cho HR.
<!-- DOCX_P0496 -->
Điều kiện sau: Pool sẵn sàng tái sử dụng, mọi thêm bớt đều có audit.
<!-- DOCX_P0497 -->
Ngoại lệ: Candidate hết consent thì không được thêm vào pool và không được liên hệ. Pool quá hạn thì khóa liên hệ, chỉ xem lịch sử.
<!-- DOCX_P0498 -->
Ghi chú — cần khách hàng xác nhận: talent pool dùng chung toàn công ty hay tách theo vacancy và đơn vị, pool gồm những tiêu chí nào (nhóm, kỹ năng, khu vực, availability, phạm vi consent), thêm bớt và chia sẻ candidate cần ai duyệt, cùng quy tắc hết hạn và liên hệ lại ứng viên trong pool.
<!-- DOCX_P0499 -->
Fields — Màn hình tìm kiếm và talent pool:
<!-- DOCX_TABLE_032 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Từ khóa | Chuỗi | Không | Tìm theo tên, email, kỹ năng, công ty cũ |
| 2 | Lọc vacancy | Dropdown | Không | Giới hạn theo một hoặc nhiều vacancy |
| 3 | Lọc trạng thái | Dropdown | Không | Chọn nhiều trạng thái pipeline |
| 4 | Lọc tags | Dropdown | Không | Chọn nhiều tags, kết hợp và hoặc theo cấu hình |
| 5 | Lọc nguồn | Dropdown | Không | Theo taxonomy nguồn |
| 6 | Lọc khu vực và availability | Dropdown | Không | Theo cấu hình talent pool |
| 7 | Chỉ còn consent | Checkbox | Không | Mặc định bật khi thêm vào pool |
| 8 | Tên pool | Chuỗi | Có | Khi lưu pool, tối đa 150 ký tự |
| 9 | Phạm vi pool | Dropdown | Có | Dùng chung hay theo vacancy và đơn vị |
| 10 | Hạn dùng pool | Ngày | Không | Quá hạn thì khóa liên hệ |
| 11 | Người quản lý pool | Reference | Có | HR chịu trách nhiệm pool |
| 12 | Lịch sử thêm bớt | Danh sách | Tự động | Ai thêm, ai bớt, khi nào |
<!-- DOCX_P0500 -->
Workflow: Không cần duyệt khi tìm kiếm. Tạo và chia sẻ pool cần HR Manager xác nhận nếu chứa dữ liệu nhạy cảm.
<!-- DOCX_P0501 -->
Ràng buộc chính: chỉ candidate còn consent mới được đưa vào pool và liên hệ lại. Kết quả tìm kiếm ẩn field nhạy cảm với người không có quyền.
<!-- DOCX_P0502 -->
### Duplicate detection và merge
<!-- DOCX_P0503 -->
Giải thích: Phát hiện hồ sơ trùng (cùng người nộp nhiều lần, qua nhiều kênh, nhiều vacancy) theo email, điện thoại, giấy tờ tùy thân, và gộp về một hồ sơ chính giữ nguyên toàn bộ lịch sử. Gộp sai phải có khả năng tách lại nên mọi thao tác đều ghi audit.
<!-- DOCX_P0504 -->
Mô tả
<!-- DOCX_P0505 -->
Actor: Hệ thống (phát hiện tự động), HR Recruiter (xác nhận), HR Manager (duyệt merge)
<!-- DOCX_P0506 -->
Trigger: Tạo hồ sơ mới, import, hoặc job quét trùng định kỳ.
<!-- DOCX_P0507 -->
Điều kiện trước: Có ít nhất hai hồ sơ nghi trùng. Người duyệt merge có quyền merge.
<!-- DOCX_P0508 -->
Luồng chính:
<!-- DOCX_P0509 -->
Hệ thống chấm điểm trùng theo email, điện thoại, giấy tờ, họ tên và ngày sinh.
<!-- DOCX_P0510 -->
Cặp nghi trùng vào hàng đợi xử lý kèm mức độ (chắc chắn, nghi ngờ).
<!-- DOCX_P0511 -->
HR mở cặp trùng, đối chiếu CV, lịch sử, nguồn, consent từng bên.
<!-- DOCX_P0512 -->
Chọn hồ sơ chính giữ lại và hồ sơ bị gộp.
<!-- DOCX_P0513 -->
Hệ thống gộp profile, CV, application, nguồn, consent, note, liên hệ, lịch sử phỏng vấn theo quy tắc survivorship.
<!-- DOCX_P0514 -->
HR Manager duyệt kết quả gộp trước khi chốt.
<!-- DOCX_P0515 -->
Hồ sơ bị gộp chuyển trạng thái merged, giữ link tới hồ sơ chính, không xóa vật lý.
<!-- DOCX_P0516 -->
Điều kiện sau: Một hồ sơ chính duy nhất, lịch sử đầy đủ từ mọi nguồn.
<!-- DOCX_P0517 -->
Ngoại lệ: Gộp nhầm thì tách lại (unmerge) khôi phục các hồ sơ gốc kèm audit. Hai agency cùng gửi một người thì áp dụng quy tắc agency ownership tại 4.5.13.
<!-- DOCX_P0518 -->
Ghi chú — cần khách hàng xác nhận: khóa phát hiện trùng gồm email, điện thoại, giấy tờ tùy thân, hộ chiếu hay tên kèm ngày sinh, ngưỡng khớp mờ là bao nhiêu, ai được merge và unmerge, và khi merge thì quy tắc giữ lại cho từng nhóm (profile, cv, application, nguồn, consent, note, liên hệ, lịch sử phỏng vấn) là gì cùng cơ chế audit và đảo ngược.
<!-- DOCX_P0519 -->
Fields — Màn hình xử lý trùng:
<!-- DOCX_TABLE_033 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Cặp nghi trùng | Reference | Tự động | Hai hồ sơ kèm điểm trùng và lý do nghi ngờ |
| 2 | Mức độ trùng | Enum | Tự động | Chắc chắn, Nghi ngờ, Yếu |
| 3 | Hồ sơ chính | Dropdown | Có | HR chọn hồ sơ giữ lại |
| 4 | Hồ sơ bị gộp | Hiển thị | Tự động | Hồ sơ còn lại trong cặp |
| 5 | Quy tắc giữ lại | Hiển thị | Tự động | Quy tắc survivorship từng nhóm dữ liệu |
| 6 | Xung đột cần quyết | Danh sách | Theo trường hợp | Các field hai bên khác nhau, HR chọn giá trị giữ |
| 7 | Người đề xuất merge | Reference | Tự động | HR thực hiện đối chiếu |
| 8 | Người duyệt merge | Reference | Có | HR Manager duyệt trước khi chốt |
| 9 | Lý do merge | Text | Có | Ghi rõ căn cứ xác định cùng một người |
| 10 | Link sau merge | Reference | Tự động | Hồ sơ bị gộp trỏ về hồ sơ chính |
| 11 | Trạng thái merge | Enum | Tự động | Proposed, Approved, Merged, Unmerged |
| 12 | Lịch sử merge | Danh sách | Tự động | Mọi lần merge và unmerge kèm người và thời điểm |
<!-- DOCX_P0520 -->
Workflow: HR đề xuất, HR Manager duyệt, hệ thống thực hiện gộp.
<!-- DOCX_P0521 -->
Ràng buộc chính: merge không xóa vật lý hồ sơ nào. Mọi merge đều có khả năng unmerge khôi phục. Consent của hồ sơ chính sau merge là giao của các consent gốc (chỉ giữ mục đích mà mọi bên đều đồng ý).
<!-- DOCX_P0522 -->
### Consent, retention, anonymization và xóa theo pháp lý
<!-- DOCX_P0523 -->
Giải thích: Ghi nhận đồng thuận xử lý dữ liệu của candidate, theo dõi hiệu lực consent, chạy job retention ẩn danh hoặc xóa khi hết hạn, và xử lý yêu cầu truy cập, sửa, xóa của chủ dữ liệu. Đây là chốt chặn pháp lý của toàn bộ kho candidate.
<!-- DOCX_P0524 -->
Mô tả
<!-- DOCX_P0525 -->
Actor: Candidate (đồng ý, rút, yêu cầu), HR Recruiter (ghi nhận), Hệ thống (job retention), HR Manager (duyệt ngoại lệ và legal hold)
<!-- DOCX_P0526 -->
Trigger: Nộp hồ sơ mới, consent hết hạn, tới kỳ retention, candidate gửi yêu cầu quyền dữ liệu.
<!-- DOCX_P0527 -->
Điều kiện trước: Mỗi hồ sơ có ít nhất một bản ghi consent. Policy retention đã cấu hình.
<!-- DOCX_P0528 -->
Luồng chính:
<!-- DOCX_P0529 -->
Khi tạo hồ sơ, ghi consent gồm nội dung, phiên bản, mục đích, kênh, thời điểm.
<!-- DOCX_P0530 -->
Candidate rút consent thì hệ thống dừng mọi liên hệ và dừng đưa vào pool ngay.
<!-- DOCX_P0531 -->
ob retention quét hồ sơ hết hạn (tính từ mốc đã chốt), liệt kê vào danh sách chờ xử lý.
<!-- DOCX_P0532 -->
HR review danh sách, áp legal hold cho hồ sơ đang tranh chấp hoặc pháp lý yêu cầu giữ.
<!-- DOCX_P0533 -->
Hồ sơ không hold thì ẩn danh (xóa định danh, giữ thống kê) hoặc xóa theo cấu hình.
<!-- DOCX_P0534 -->
Attachment của hồ sơ bị xóa thì xóa cùng, backup xử lý theo policy.
<!-- DOCX_P0535 -->
Yêu cầu truy cập, sửa, xóa của candidate được tiếp nhận, xác minh danh tính, duyệt và hoàn tất theo SLA.
<!-- DOCX_P0536 -->
Điều kiện sau: Dữ liệu còn lại đều có consent hiệu lực hoặc legal hold hợp lệ.
<!-- DOCX_P0537 -->
Ngoại lệ: Hồ sơ đang ở pipeline active (interview, offer) thì hoãn retention tới khi pipeline đóng. Legal hold chỉ HR Manager được đặt và gỡ, có thời hạn.
<!-- DOCX_P0538 -->
Ghi chú — cần khách hàng xác nhận: kỳ retention tính từ mốc nào và bao lâu, ẩn danh hay xóa những field và attachment nào, ai duyệt ngoại lệ và legal hold, yêu cầu truy cập sửa xóa của candidate xử lý theo sla nào và dữ liệu downstream, backup, báo cáo đã xuất được xử lý thế nào.
<!-- DOCX_P0539 -->
Fields — Tab consent và privacy:
<!-- DOCX_TABLE_034 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Nội dung consent | Text | Có | Bản text candidate đã đồng ý |
| 2 | Phiên bản consent | Chuỗi | Có | Version của nội dung consent |
| 3 | Mục đích | Danh sách | Có | Tuyển dụng, talent pool, thống kê, mục đích khác |
| 4 | Kênh ghi nhận | Enum | Có | Public form, email, trực tiếp, agency, import |
| 5 | Thời điểm đồng ý | Ngày giờ | Có | Ghi nhận chính xác để tính hiệu lực |
| 6 | Hiệu lực tới | Ngày | Tự động | Tính từ thời điểm đồng ý cộng kỳ hiệu lực |
| 7 | Trạng thái consent | Enum | Tự động | Active, Expired, Withdrawn |
| 8 | Rút consent | Checkbox + Ngày | Theo trường hợp | Ghi thời điểm rút, dừng liên hệ ngay |
| 9 | Legal hold | Checkbox + Lý do | Theo trường hợp | Chỉ HR Manager đặt, có thời hạn |
| 10 | Hành động retention | Enum | Tự động | Giữ, Ẩn danh, Xóa — theo policy và trạng thái |
| 11 | Yêu cầu dữ liệu | Dropdown | Theo trường hợp | Truy cập, Sửa, Xóa — kèm SLA xử lý |
| 12 | Lịch sử consent | Danh sách | Tự động | Mọi lần đồng ý, rút, gia hạn kèm bằng chứng |
<!-- DOCX_P0540 -->
Workflow: Ghi và rút consent có hiệu lực ngay. Retention dạng ẩn danh hoặc xóa cần HR review, legal hold cần HR Manager duyệt.
<!-- DOCX_P0541 -->
Ràng buộc chính: không consent thì không tạo hồ sơ public và không đưa vào pool. Rút consent thì dừng liên hệ ngay lập tức. Mọi hành động retention và xóa đều ghi audit để chứng minh tuân thủ.
<!-- DOCX_P0542 -->
### Phân quyền salary và assessment
<!-- DOCX_P0543 -->
Giải thích: Giới hạn ai được xem và sửa expected salary, current salary, salary proposal, kết quả đánh giá và interview notes. Interviewer chỉ thấy thông tin chuyên môn cần thiết để tránh thiên kiến, dữ liệu nhạy cảm chỉ HR, Line Manager và Management được xem.
<!-- DOCX_P0544 -->
Mô tả
<!-- DOCX_P0545 -->
Actor: Admin phân quyền (cấu hình), HR Recruiter và HR Manager (xem đầy đủ), Line Manager và Management (xem theo vacancy), Interviewer (xem hạn chế)
<!-- DOCX_P0546 -->
Trigger: Mở hồ sơ candidate, mở báo cáo, export dữ liệu.
<!-- DOCX_P0547 -->
Điều kiện trước: Ma trận quyền đã cấu hình theo role và vacancy.
<!-- DOCX_P0548 -->
Luồng chính:
<!-- DOCX_P0549 -->
Hệ thống xác định role của người xem và vacancy của hồ sơ.
<!-- DOCX_P0550 -->
Tab lương chỉ hiện với HR, Line Manager của vacancy và Management, ẩn hoàn toàn với interviewer.
<!-- DOCX_P0551 -->
Tab đánh giá và interview notes chi tiết chỉ hiện với HR và người ra quyết định, interviewer chỉ thấy lịch và tiêu chí chấm của mình.
<!-- DOCX_P0552 -->
Grid tìm kiếm và export tự ẩn cột nhạy cảm với người không có quyền.
<!-- DOCX_P0553 -->
Sửa salary chỉ HR được sửa, mỗi lần sửa ghi audit giá trị cũ và mới.
<!-- DOCX_P0554 -->
Truy cập trái quyền bị chặn và log lại để HR Manager review.
<!-- DOCX_P0555 -->
Điều kiện sau: Mỗi người chỉ thấy đúng phần mình được phép.
<!-- DOCX_P0556 -->
Ngoại lệ: Trường hợp đặc biệt cần xem (kiểm toán, khiếu nại) thì HR Manager cấp quyền tạm thời có thời hạn.
<!-- DOCX_P0557 -->
Ghi chú — cần khách hàng xác nhận: danh sách chính xác ai được xem expected salary, current salary, salary proposal, assessment và interview notes, interviewer có được xem feedback của người khác trước khi nộp chấm của mình không, và field nào bị ẩn để giảm thiên kiến khi chấm.
<!-- DOCX_P0558 -->
Fields — Ma trận quyền (xem và cấu hình):
<!-- DOCX_TABLE_035 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Role | Enum | Có | HR Recruiter, HR Manager, Line Manager, Management, Interviewer |
| 2 | Nhóm dữ liệu | Enum | Có | Lương, Đánh giá, Interview notes, Y tế, Liên hệ |
| 3 | Quyền xem | Checkbox | Có | Bật tắt theo từng role và nhóm |
| 4 | Quyền sửa | Checkbox | Có | Chỉ HR được sửa lương, interviewer chỉ sửa chấm của mình |
| 5 | Phạm vi vacancy | Dropdown | Có | Vacancy mình phụ trách hay toàn bộ |
| 6 | Quyền tạm thời | Checkbox + Hạn | Theo trường hợp | HR Manager cấp, tự hết hạn |
| 7 | Log truy cập | Danh sách | Tự động | Ai xem field nhạy cảm, khi nào |
| 8 | Cảnh báo trái quyền | Hiển thị | Tự động | Báo cho HR Manager khi có truy cập bị chặn lặp lại |
| 9 | Ẩn cột export | Checkbox | Có | Cột nhạy cảm tự loại khỏi file export |
| 10 | Người cấu hình | Reference | Tự động | Lưu để audit |
<!-- DOCX_P0559 -->
Workflow: Cấu hình quyền do admin thực hiện, HR Manager xác nhận. Áp dụng tự động mỗi lần mở dữ liệu.
<!-- DOCX_P0560 -->
Ràng buộc chính: ẩn là ẩn hoàn toàn, không hiển thị mờ hay một phần. Mọi lần xem field nhạy cảm đều có log. Sửa salary luôn ghi giá trị cũ và mới.
<!-- DOCX_P0561 -->
### Lịch sử interview và assessment
<!-- DOCX_P0562 -->
Giải thích: Tổng hợp toàn bộ lịch phỏng vấn, người tham gia, nhận xét, điểm số và kết quả đánh giá của candidate trong vacancy theo quyền xem. Đây là bằng chứng cho quyết định chọn hoặc loại.
<!-- DOCX_P0563 -->
Mô tả
<!-- DOCX_P0564 -->
Actor: HR Recruiter (điều phối và tổng hợp), Interviewer (ghi nhận xét và điểm của mình), Line Manager và Management (xem để quyết định)
<!-- DOCX_P0565 -->
Trigger: Có vòng phỏng vấn mới được lên lịch, interviewer nộp nhận xét, có kết quả đánh giá.
<!-- DOCX_P0566 -->
Điều kiện trước: Candidate ở trạng thái Interviewing. Vòng phỏng vấn đã được tạo ở M03.03.
<!-- DOCX_P0567 -->
Luồng chính:
<!-- DOCX_P0568 -->
HR lên lịch vòng phỏng vấn, ghi loại vòng, thời gian, địa điểm hoặc link, panel.
<!-- DOCX_P0569 -->
Interviewer xem lịch và tiêu chí chấm của mình (không thấy chấm của người khác trước khi nộp).
<!-- DOCX_P0570 -->
Interviewer nộp nhận xét và điểm theo thang đã chốt.
<!-- DOCX_P0571 -->
Hệ thống tổng hợp điểm, hiển thị missing evaluator và cảnh báo thiếu chấm.
<!-- DOCX_P0572 -->
HR tổng hợp thành báo cáo vòng, chuyển Line Manager rồi Management theo M03.03.
<!-- DOCX_P0573 -->
Kết quả test và assessment từ hệ thống ngoài được map về và hiển thị kèm nguồn.
<!-- DOCX_P0574 -->
Toàn bộ lịch sử giữ nguyên, không sửa sau khi vòng đã chốt.
<!-- DOCX_P0575 -->
Điều kiện sau: Lịch sử đầy đủ, sẵn sàng cho quyết định.
<!-- DOCX_P0576 -->
Ngoại lệ: Interviewer vắng thì reschedule, no-show của candidate ghi rõ để quyết định. Thiếu chấm quá hạn thì escalate cho HR.
<!-- DOCX_P0577 -->
Ghi chú — cần khách hàng xác nhận: mỗi vacancy có mấy vòng phỏng vấn và loại vòng nào, thang điểm và trọng số từng tiêu chí cùng công thức tổng hợp khi thiếu người chấm hoặc điểm hòa, và interviewer vắng, candidate no-show, reschedule được xử lý thế nào.
<!-- DOCX_P0578 -->
Fields — Lịch sử interview và assessment:
<!-- DOCX_TABLE_036 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Vòng phỏng vấn | Chuỗi | Có | Tên vòng theo cấu hình pipeline selection |
| 2 | Loại vòng | Dropdown | Có | Trực tiếp, online, test, assessment ngoài |
| 3 | Thời gian | Ngày giờ | Có | Ghi kèm múi giờ áp dụng |
| 4 | Địa điểm hoặc link | Chuỗi | Có | Phòng họp hoặc link online |
| 5 | Panel | Danh sách | Có | Người tham gia và vai trò từng người |
| 6 | Nhận xét từng người | Text | Có | Interviewer chỉ sửa phần của mình |
| 7 | Điểm từng tiêu chí | Số | Có | Theo thang điểm đã chốt |
| 8 | Điểm tổng hợp | Số | Tự động | Tính theo công thức đã chốt |
| 9 | Kết quả test ngoài | Reference | Theo trường hợp | Map từ hệ thống cung cấp test |
| 10 | Trạng thái vòng | Enum | Tự động | Scheduled, Done, No-show, Rescheduled, Cancelled |
| 11 | Người chốt vòng | Reference | Có | HR chốt sau khi đủ chấm |
| 12 | Khóa sửa | Checkbox | Tự động | Vòng đã chốt thì khóa, sửa phải mở khóa có duyệt |
<!-- DOCX_P0579 -->
Workflow: Interviewer nộp chấm không cần duyệt. Chốt vòng do HR thực hiện sau khi đủ chấm.
<!-- DOCX_P0580 -->
Ràng buộc chính: interviewer không xem chấm của người khác trước khi nộp. Vòng đã chốt thì khóa sửa. Điểm tổng hợp theo đúng công thức đã chốt, không tính tay ngoài hệ thống.
<!-- DOCX_P0581 -->
### Export candidate
<!-- DOCX_P0582 -->
Giải thích: Xuất danh sách hoặc hồ sơ candidate ra file để báo cáo, trình duyệt và bàn giao. Export dữ liệu cá nhân bị kiểm soát chặt: ẩn cột nhạy cảm theo quyền và ghi log ai xuất cái gì.
<!-- DOCX_P0583 -->
Mô tả
<!-- DOCX_P0584 -->
Actor: HR Recruiter, HR Manager, Line Manager (vacancy mình)
<!-- DOCX_P0585 -->
Trigger: Cần báo cáo pipeline, trình danh sách ngắn, bàn giao hồ sơ.
<!-- DOCX_P0586 -->
Điều kiện trước: Người xuất có quyền xem phạm vi dữ liệu sắp xuất.
<!-- DOCX_P0587 -->
Luồng chính:
<!-- DOCX_P0588 -->
Chọn phạm vi (một hồ sơ, danh sách đã lọc, cả talent pool).
<!-- DOCX_P0589 -->
Chọn mẫu export (danh sách ngắn, đầy đủ, rút gọn ẩn nhạy cảm).
<!-- DOCX_P0590 -->
Hệ thống tự loại cột nhạy cảm theo quyền người xuất.
<!-- DOCX_P0591 -->
Render file, gắn watermark và mã tra cứu.
<!-- DOCX_P0592 -->
Tải file, ghi log ai xuất, lúc nào, phạm vi nào, mẫu nào.
<!-- DOCX_P0593 -->
File chứa dữ liệu cá nhân thì cảnh báo bảo mật khi tải.
<!-- DOCX_P0594 -->
Điều kiện sau: File phản ánh đúng dữ liệu và quyền tại thời điểm xuất.
<!-- DOCX_P0595 -->
Ngoại lệ: Xuất vượt số lượng cấu hình thì phải chia nhỏ hoặc xin quyền. Mẫu chưa cấu hình thì báo cho admin.
<!-- DOCX_P0596 -->
Ghi chú — cần khách hàng xác nhận: ai được export dữ liệu cá nhân của candidate và tới mức nào, báo cáo funnel và nguồn đếm theo candidate duy nhất hay theo application, và ngưỡng ẩn danh tối thiểu khi báo cáo nhóm nhỏ là bao nhiêu.
<!-- DOCX_P0597 -->
Fields — Dialog export:
<!-- DOCX_TABLE_037 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Phạm vi export | Dropdown | Có | Một hồ sơ, danh sách đã lọc, talent pool |
| 2 | Mẫu export | Dropdown | Có | Danh sách ngắn, đầy đủ, rút gọn ẩn nhạy cảm |
| 3 | Cột được xuất | Danh sách | Tự động | Tự loại cột nhạy cảm theo quyền |
| 4 | Watermark | Hiển thị | Tự động | Gắn người xuất và thời điểm lên file |
| 5 | Mã tra cứu | Chuỗi | Tự động | Mã duy nhất mỗi lần xuất |
| 6 | Người xuất | Reference | Tự động | Lưu để audit |
| 7 | Thời điểm xuất | Ngày giờ | Tự động | Ghi nhận để đối chiếu |
| 8 | Lý do export | Text | Có | Bắt buộc khi export dữ liệu cá nhân hàng loạt |
| 9 | Cảnh báo bảo mật | Hiển thị | Tự động | Nhắc bảo vệ file chứa dữ liệu cá nhân |
| 10 | Log export | Danh sách | Tự động | Lịch sử mọi lần xuất của người này |
<!-- DOCX_P0598 -->
Workflow: Không cần duyệt với mẫu trong quyền. Export hàng loạt dữ liệu cá nhân cần HR Manager xác nhận.
<!-- DOCX_P0599 -->
Ràng buộc chính: cột nhạy cảm tự loại theo quyền, không phụ thuộc người xuất tự bỏ. Mọi lần export dữ liệu cá nhân đều có log.
<!-- DOCX_P0600 -->
### Gửi email liên hệ candidate
<!-- DOCX_P0601 -->
Giải thích: Hệ thống gửi email cho candidate (xác nhận nhận hồ sơ, mời phỏng vấn, thông báo kết quả, đề nghị bổ sung) từ template có version. Mọi email đi và về, bounce, hủy đăng ký đều được log trên hồ sơ để HR nắm toàn bộ liên hệ.
<!-- DOCX_P0602 -->
Mô tả
<!-- DOCX_P0603 -->
Actor: Hệ thống (gửi), HR Recruiter (soạn từ template), Candidate (nhận và phản hồi)
<!-- DOCX_P0604 -->
Trigger: Chuyển trạng thái pipeline, tới lịch phỏng vấn, cần bổ sung hồ sơ.
<!-- DOCX_P0605 -->
Điều kiện trước: Hồ sơ còn consent và chưa rút liên hệ. Địa chỉ email hợp lệ.
<!-- DOCX_P0606 -->
Luồng chính:
<!-- DOCX_P0607 -->
HR chọn template theo sự kiện (nhận hồ sơ, mời phỏng vấn, cảm ơn, bổ sung).
<!-- DOCX_P0608 -->
Hệ thống điền tự động tên, vacancy, thời gian, địa điểm, người liên hệ.
<!-- DOCX_P0609 -->
HR kiểm tra và bấm gửi (hoặc hệ thống tự gửi với sự kiện cấu hình auto).
<!-- DOCX_P0610 -->
Ghi log email trên hồ sơ (template version, người gửi, thời điểm).
<!-- DOCX_P0611 -->
Phản hồi của candidate (reply) được gắn vào hồ sơ.
<!-- DOCX_P0612 -->
Bounce thì đánh dấu liên hệ lỗi và báo HR dùng kênh khác.
<!-- DOCX_P0613 -->
Candidate hủy đăng ký thì dừng email marketing, chỉ giữ email nghiệp vụ bắt buộc.
<!-- DOCX_P0614 -->
Điều kiện sau: Lịch sử liên hệ đầy đủ trên hồ sơ.
<!-- DOCX_P0615 -->
Ngoại lệ: Hồ sơ rút consent thì chặn gửi ngay. Email lỗi liên tục thì chuyển sang liên hệ điện thoại.
<!-- DOCX_P0616 -->
Fields — Log liên hệ trên hồ sơ:
<!-- DOCX_TABLE_038 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Loại liên hệ | Enum | Tự động | Email, SMS, call, portal — email là chính |
| 2 | Template | Reference | Có | Mẫu dùng, ghi version tại lúc gửi |
| 3 | Người gửi | Reference | Tự động | HR hoặc hệ thống tự động |
| 4 | Thời điểm gửi | Ngày giờ | Tự động | Ghi nhận để đối chiếu |
| 5 | Trạng thái | Enum | Tự động | Sent, Bounced, Replied, Unsubscribed |
| 6 | Nội dung đã gửi | Text | Tự động | Bản đã render để tra cứu |
| 7 | Phản hồi | Text | Theo trường hợp | Reply của candidate gắn vào đây |
| 8 | Ghi chú private | Text | Không | Note nội bộ của recruiter, không gửi candidate |
| 9 | Kênh dự phòng | Enum | Theo trường hợp | Điện thoại khi email bounce |
| 10 | Lịch sử liên hệ | Danh sách | Tự động | Toàn bộ liên hệ của hồ sơ theo thời gian |
<!-- DOCX_P0617 -->
Workflow: Tự động hoặc HR bấm gửi, không cần duyệt thêm.
<!-- DOCX_P0618 -->
Ràng buộc chính: mọi liên hệ đều log trên hồ sơ. Template có version, gửi bản nào thì lưu bản đó. Tôn trọng rút consent và hủy đăng ký ngay lập tức.
<!-- DOCX_P0619 -->
### Source attribution và agency ownership
<!-- DOCX_P0620 -->
Giải thích: Xác định nguồn chính thức của candidate khi hồ sơ đến từ nhiều kênh (tự nộp, giới thiệu, agency) để tính phí, báo cáo và giải quyết tranh chấp khi hai agency cùng gửi một người hoặc candidate tự nộp sau khi agency đã gửi.
<!-- DOCX_P0621 -->
Mô tả
<!-- DOCX_P0622 -->
Actor: HR Recruiter (xác định), HR Manager (quyết định tranh chấp)
<!-- DOCX_P0623 -->
Trigger: Hồ sơ có nhiều nguồn, tới kỳ tính phí agency, phát sinh tranh chấp nguồn.
<!-- DOCX_P0624 -->
Điều kiện trước: Mỗi lần nhận hồ sơ đều ghi nguồn và thời điểm. Quy tắc first-touch hay last-touch đã chốt.
<!-- DOCX_P0625 -->
Luồng chính:
<!-- DOCX_P0626 -->
Hệ thống liệt kê mọi nguồn đã ghi của hồ sơ kèm thời điểm và bằng chứng.
<!-- DOCX_P0627 -->
HR áp quy tắc attribution đã chốt để chọn nguồn chính thức.
<!-- DOCX_P0628 -->
Nguồn chính thức dùng cho báo cáo và tính phí, các nguồn còn lại giữ làm tham khảo.
<!-- DOCX_P0629 -->
Tranh chấp agency thì HR Manager quyết định theo thời hạn ownership và bằng chứng gửi.
<!-- DOCX_P0630 -->
Candidate tự nộp sau agency trong thời hạn ownership thì vẫn tính agency (nếu quy tắc vậy).
<!-- DOCX_P0631 -->
Ghi quyết định nguồn kèm lý do và audit.
<!-- DOCX_P0632 -->
Nguồn chính thức bị khóa sửa sau khi chốt phí, sửa phải mở khóa có duyệt.
<!-- DOCX_P0633 -->
Điều kiện sau: Mỗi hồ sơ có một nguồn chính thức rõ ràng.
<!-- DOCX_P0634 -->
Ngoại lệ: Không đủ bằng chứng thì nguồn về trạng thái disputed, tạm dừng tính phí tới khi quyết xong.
<!-- DOCX_P0635 -->
Ghi chú — cần khách hàng xác nhận: nguồn chính thức tính theo lần chạm đầu hay lần chạm cuối hay recruiter chọn tay, thời hạn ownership của agency là bao lâu và tính phí thế nào, candidate tự nộp sau agency hoặc hai agency cùng gửi một người thì giải quyết ra sao, và nguồn có được sửa sau khi chốt phí không.
<!-- DOCX_P0636 -->
Fields — Tab nguồn:
<!-- DOCX_TABLE_039 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Danh sách nguồn | Danh sách | Tự động | Mọi nguồn kèm thời điểm và bằng chứng |
| 2 | Nguồn chính thức | Dropdown | Có | Nguồn dùng cho phí và báo cáo |
| 3 | Quy tắc áp dụng | Enum | Có | First-touch, Last-touch, Recruiter chọn |
| 4 | Agency | Reference | Theo trường hợp | Agency gửi hồ sơ, kèm thời hạn ownership |
| 5 | Người giới thiệu | Reference | Theo trường hợp | Nhân viên giới thiệu (nếu có) |
| 6 | Bằng chứng gửi | File | Theo trường hợp | Email hoặc file agency gửi |
| 7 | Tranh chấp | Checkbox + Text | Theo trường hợp | Đánh dấu disputed và ghi rõ các bên |
| 8 | Người quyết định | Reference | Có | HR Manager quyết tranh chấp |
| 9 | Lý do quyết định | Text | Có | Bắt buộc khi có tranh chấp |
| 10 | Khóa sau chốt phí | Checkbox | Tự động | Khóa sửa nguồn sau khi tính phí |
<!-- DOCX_P0637 -->
Workflow: HR đề xuất nguồn chính thức, HR Manager quyết định khi tranh chấp.
<!-- DOCX_P0638 -->
Ràng buộc chính: mỗi hồ sơ có đúng một nguồn chính thức. Quyết định tranh chấp luôn có lý do và bằng chứng. Nguồn đã chốt phí thì khóa sửa.
<!-- DOCX_P0639 -->
## Business Rules
<!-- DOCX_TABLE_040 -->
| Rule | Chi tiết |
| --- | --- |
| Thuộc vacancy | Mỗi candidate record thuộc một recruitment (vacancy) cụ thể, không có hồ sơ lơ lửng |
| Thông tin tối thiểu | Tên, email, background, kinh nghiệm gồm vị trí, thời gian, công ty cũ, lĩnh vực công ty cũ là bắt buộc |
| CV quét an toàn | Mọi CV và attachment phải qua quét an toàn, chỉ file sạch mới được lưu |
| Upload nhiều file | Mỗi hồ sơ có một CV chính và nhiều file bổ sung, CV thay thế giữ lịch sử version |
| Tags chuẩn | Tags tuân thủ taxonomy, tags nhạy cảm bị cấm, thay đổi tags ghi audit |
| Pipeline có kiểm soát | Chuyển trạng thái chỉ theo luồng cho phép, từ chối luôn có lý do, lịch sử không bao giờ xóa |
| Consent bắt buộc | Hồ sơ public thiếu consent thì không được tạo, rút consent thì dừng liên hệ ngay |
| Retention theo mốc | Hết kỳ retention mà không có legal hold thì ẩn danh hoặc xóa cả file đính kèm |
| Legal hold | Chỉ HR Manager được đặt và gỡ legal hold, có thời hạn và lý do |
| Dữ liệu hạn chế | Lương, assessment, interview notes ẩn hoàn toàn với người không có quyền, mọi lần xem đều log |
| Interviewer mù chấm | Interviewer không xem chấm của người khác trước khi nộp chấm của mình |
| Vòng chốt thì khóa | Vòng phỏng vấn đã chốt thì khóa sửa, mở khóa cần duyệt |
| Nguồn duy nhất | Mỗi hồ sơ có đúng một nguồn chính thức, tranh chấp do HR Manager quyết có lý do |
| Talent pool sạch | Chỉ candidate còn consent mới được vào pool và liên hệ lại, hết hạn thì khóa pool |
| Export kiểm soát | Cột nhạy cảm tự loại theo quyền, export hàng loạt dữ liệu cá nhân cần xác nhận và ghi log |
| Liên hệ có log | Mọi email, reply, bounce, hủy đăng ký đều log trên hồ sơ, template có version |
| Merge giữ lịch sử | Merge không xóa vật lý, giữ toàn bộ lịch sử, gộp nhầm thì unmerge khôi phục |
| Xung đột agency | Hai agency cùng gửi một người thì áp ownership và bằng chứng, disputed thì dừng tính phí |
<!-- DOCX_P0640 -->
Ghi chú — cần khách hàng xác nhận: toàn bộ các điểm còn mở gồm mô hình dùng chung hay tách record theo vacancy, taxonomy field bắt buộc và nguồn, ngưỡng khớp mờ và survivorship khi merge, mốc và kỳ retention cùng danh mục ẩn danh, ma trận quyền lương và đánh giá, thang điểm và công thức tổng hợp, ownership agency, tiêu chí talent pool, sla yêu cầu dữ liệu, mapping import legacy, cách đếm funnel, cùng golden cases gồm merge nhầm, đa application, tranh chấp agency, rút consent, ẩn danh retention, cv mã độc và yêu cầu xóa với kết quả mong đợi từng case.
<!-- DOCX_P0641 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_041 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Nhận hồ sơ public | Candidate (xác nhận đã nhận) | HR Recruiter phụ trách |
| Chuyển sang Shortlisted | HR Recruiter | HR Manager |
| Mời phỏng vấn | Candidate | HR Recruiter, Line Manager |
| Kết quả vòng (nội bộ) | Line Manager | HR Manager, HR Recruiter |
| Bị loại (thư cảm ơn) | Candidate | HR Recruiter |
| Candidate rút hồ sơ | HR Recruiter | HR Manager |
| Phát hiện trùng cần xử lý | HR Recruiter | HR Manager |
| Consent sắp hết hạn | HR Recruiter | HR Manager |
| Retention sắp chạy | HR Recruiter | HR Manager |
| Export dữ liệu cá nhân hàng loạt | HR Manager (xác nhận) | HR Recruiter |
<!-- DOCX_P0642 -->
## Báo cáo
<!-- DOCX_TABLE_042 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Pipeline theo vacancy | HR, Line Manager (vacancy mình) | Số lượng từng trạng thái, aging hồ sơ |
| 2 | Funnel tuyển dụng | HR Manager, Management | Tỉ lệ chuyển từng bước, đếm theo application hay candidate chờ chốt |
| 3 | Báo cáo nguồn | HR Manager | Hiệu quả từng nguồn, chi phí agency, tranh chấp |
| 4 | Báo cáo talent pool | HR | Quy mô pool, hạn dùng, tỉ lệ tái liên hệ thành công |
| 5 | Báo cáo retention và consent | HR Manager | Consent sắp hết, hồ sơ chờ ẩn danh hoặc xóa, legal hold |
<!-- DOCX_P0643 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_043 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Taxonomy nguồn | HR Manager | Danh mục nguồn, agency, người giới thiệu |
| 2 | Taxonomy tags | HR Manager | Danh mục tags chuẩn, tags cấm, quyền tạo tự do |
| 3 | Pipeline và luồng chuyển | HR Manager | Trạng thái, đường chuyển cho phép, lý do bắt buộc |
| 4 | Ngưỡng trùng và survivorship | HR Manager | Khóa dedup, ngưỡng khớp, quy tắc giữ lại khi merge |
| 5 | Consent và retention | HR Manager | Nội dung và version consent, kỳ hiệu lực, kỳ retention, hành động ẩn danh hoặc xóa |
| 6 | Ma trận quyền nhạy cảm | Admin | Ai xem và sửa lương, đánh giá, notes theo role và vacancy |
| 7 | Thang điểm phỏng vấn | HR Manager | Tiêu chí, trọng số, công thức tổng hợp |
| 8 | Template email candidate | HR Manager | Mẫu theo sự kiện, có version |
| 9 | Giới hạn upload và export | Admin | Định dạng, dung lượng, số file, ngưỡng export cần xác nhận |
<!-- DOCX_P0644 -->
## Phụ thuộc
<!-- DOCX_P0645 -->
Attachment và quét file an toàn, notification và template email (M01 dùng chung). Organization, position và vacancy (M02 dùng chung). Bảo mật form công khai và riêng tư dữ liệu (M07 dùng chung). Kết quả interview và assessment từ M03.03 tổng hợp về. Offer và hand-off tại M03.03 đọc dữ liệu candidate. Audit trail cho mọi tạo, sửa, chuyển trạng thái, merge, export, xóa.
<!-- DOCX_P0646 -->
# M03.03 — Selection, Offer & Pre-employment
<!-- DOCX_P0647 -->
## Mục đích
<!-- DOCX_P0648 -->
Quản lý toàn bộ chặng cuối của tuyển dụng từ khi candidate vào vòng selection cho tới khi sẵn sàng onboard thành employee. Cụ thể gồm lập interview report và recommendation theo workflow HR cùng Interviewers trình Line Manager rồi Management, sinh Offer Letter kèm salary proposal có phân quyền chặt, trình duyệt offer theo ngưỡng, gửi offer và theo dõi phản hồi Accepted, Rejected, Expired, Withdrawn, tổ chức pre-employment health check với quyền dữ liệu y tế riêng, sinh pre-employment forms và gửi tới từng PIC, vận hành checklist configurable có hạn hoàn thành và bằng chứng, thu thập required documents (ảnh, giấy tờ tùy thân, mã số thuế, mã bảo hiểm xã hội, liên hệ khẩn cấp, người phụ thuộc giảm trừ thuế và các giấy tờ khác), xem timeline toàn trình của candidate, xuất Offer ra PDF có version, duyệt offer ở từng cấp, đóng candidate khi hoàn tất hoặc dừng, và bàn giao candidate trúng tuyển sang employee bằng mapping, review và audit đầy đủ mà không tạo trùng Employee ID, không mất nguồn gốc application, offer, checklist và không sao chép dữ liệu chưa có consent.
<!-- DOCX_P0649 -->
Quy tắc then chốt: hệ thống sinh Offer Letter và salary proposal từ dữ liệu đã duyệt, mọi version offer đều giữ lại. Candidate accepted phải qua health check và hoàn thành checklist pre-employment trước khi hand-off. Dữ liệu y tế chỉ người có quyền y tế được xem.
<!-- DOCX_P0650 -->
## Actors
<!-- DOCX_P0651 -->
HR Recruiter (điều phối selection, chuẩn bị offer, sinh forms, theo dõi checklist), Interviewer và Panel (chấm và ký report), Line Manager (nhận report và xác nhận), DGM và GM thuộc Management (phê duyệt), HR Manager (review offer và salary proposal), PIC checklist (thực hiện từng đầu việc), Candidate (nhận offer, phản hồi, khám sức khỏe, nộp hồ sơ), đơn vị y tế (ghi nhận health check), cùng M01 (approval, notification, PDF), M02 (employee schema, Employee ID) — xem Mục 2.1.
<!-- DOCX_P0652 -->
## Sơ đồ Workflow
<!-- DOCX_P0653 -->
![Embedded DOCX image image3.png](assets-v2/image3.png)
<!-- DOCX_P0654 -->
Luồng selection tới pre-employment
<!-- DOCX_P0655 -->
## Workflow selection, offer và pre-employment
<!-- DOCX_P0656 -->
Workflow báo cáo phỏng vấn và đề xuất:
<!-- DOCX_TABLE_044 -->
| Bước | Thực hiện |
| --- | --- |
| 1 | HR và Interviewers lập interview report và recommendation cho candidate |
| 2 | Trình Line Manager xem xét và cho ý kiến |
| 3 | Trình Management (DGM rồi GM theo phân quyền) quyết định cuối |
| 4 | Quyết định chọn thì đi tiếp offer, quyết định loại thì candidate sang Rejected kèm lý do |
<!-- DOCX_P0657 -->
Workflow offer và salary proposal:
<!-- DOCX_TABLE_045 -->
| Bước | Thực hiện |
| --- | --- |
| 1 | HR Recruiter chuẩn bị Offer Letter và salary proposal từ template |
| 2 | HR Manager review nội dung và mức đề xuất |
| 3 | Line Manager xác nhận position, ngày bắt đầu, đơn vị |
| 4 | Management phê duyệt theo ngưỡng (grade, amount, budget variance) |
| 5 | Gửi offer cho candidate, theo dõi Accepted, Rejected, Expired, Withdrawn |
<!-- DOCX_P0658 -->
Chuỗi pre-employment sau Accepted:
<!-- DOCX_TABLE_046 -->
| Bước | Thực hiện |
| --- | --- |
| 1 | Candidate thực hiện health check, ghi nhận kết quả theo quyền y tế |
| 2 | HR sinh pre-employment forms và gửi tới từng PIC |
| 3 | PIC thu thập required documents và cập nhật bằng chứng hoàn thành |
| 4 | Checklist đủ điều kiện thì hand-off sang employee draft, tạo Employee ID đúng thời điểm đã chốt |
<!-- DOCX_P0659 -->
## Use Cases
<!-- DOCX_P0660 -->
13 use case dưới đây quy về một số ít màn hình — nhiều use case dùng chung màn hình candidate và offer, còn các use case hệ thống thì không có màn hình:
<!-- DOCX_TABLE_047 -->
| Use cases | Màn hình / UI |
| --- | --- |
| Interview report và recommendation (5.5.1) · Xem timeline candidate (5.5.9) | Màn hình selection (report, quyết định, timeline) |
| Generate Offer Letter và salary proposal (5.5.2) · Theo dõi Accepted, Rejected, Expired, Withdrawn (5.5.3) · Xuất Offer PDF (5.5.10) · Duyệt Offer (5.5.11) | Màn hình Offer (soạn, duyệt, gửi, theo dõi, xuất PDF) |
| Health check (5.5.4) | Màn hình health check (quyền y tế riêng) |
| Generate pre-employment forms và gửi PIC (5.5.5) · Checklist configurable (5.5.6) · Thu thập required docs (5.5.7) | Màn hình pre-employment (forms, checklist, hồ sơ) |
| Candidate-to-employee hand-off (5.5.8) | Màn hình hand-off (mapping, review, audit) |
| Đóng candidate (5.5.12) | Hồ sơ candidate (nút đóng) |
| Gửi email thông báo (5.5.13) | Hệ thống — không có màn hình |
<!-- DOCX_P0661 -->
→ 5 màn hình tổng cộng (HR 3 · Management và Approver 1 · PIC 1) + 1 use case hệ thống nền.
<!-- DOCX_P0662 -->
### Interview report và recommendation workflow
<!-- DOCX_P0663 -->
Giải thích: HR cùng Interviewers tổng hợp nhận xét và điểm các vòng thành báo cáo phỏng vấn kèm khuyến nghị (chọn, loại, giữ), trình Line Manager rồi Management quyết định. Đây là căn cứ chính thức cho mọi offer phát ra sau này.
<!-- DOCX_P0664 -->
Mô tả
<!-- DOCX_P0665 -->
Actor: HR Recruiter (tổng hợp), Interviewer và Panel (chấm và ký), Line Manager (ý kiến), Management (quyết định)
<!-- DOCX_P0666 -->
Trigger: Candidate hoàn tất các vòng phỏng vấn của vacancy.
<!-- DOCX_P0667 -->
Điều kiện trước: Mọi vòng đã chốt điểm. Người chấm đã nộp đủ (hoặc đã ghi missing evaluator).
<!-- DOCX_P0668 -->
Luồng chính:
<!-- DOCX_P0669 -->
HR gom nhận xét, điểm từng vòng và kết quả test thành dự thảo report.
<!-- DOCX_P0670 -->
Từng interviewer kiểm tra và ký phần của mình, panel ghi khuyến nghị chung.
<!-- DOCX_P0671 -->
HR chốt report gồm điểm tổng hợp, điểm mạnh, điểm yếu, rủi ro, khuyến nghị.
<!-- DOCX_P0672 -->
Trình Line Manager cho ý kiến (đồng ý, cần thêm vòng, loại).
<!-- DOCX_P0673 -->
Trình Management quyết định cuối (chọn đi tiếp offer, loại, giữ).
<!-- DOCX_P0674 -->
Quyết định và lý do ghi vào hồ sơ, khóa report.
<!-- DOCX_P0675 -->
Candidate được chọn thì chuyển sang chuẩn bị offer theo 5.5.2, bị loại thì sang Rejected kèm lý do.
<!-- DOCX_P0676 -->
Điều kiện sau: Report đã khóa, quyết định rõ ràng, sẵn sàng cho bước tiếp.
<!-- DOCX_P0677 -->
Ngoại lệ: Thiếu chấm thì ghi missing và áp công thức đã chốt, không chờ vô hạn. Panel bất đồng thì ghi ý kiến thiểu số kèm theo.
<!-- DOCX_P0678 -->
Ghi chú — cần khách hàng xác nhận: management trong workflow này gồm những role và cấp nào, panel biểu quyết chung một lần hay từng người ký riêng rồi tổng hợp, thang điểm trọng số và công thức tổng hợp khi thiếu chấm hoặc hòa điểm là gì, và quyết định giữ candidate thì giữ bao lâu và ở trạng thái nào.
<!-- DOCX_P0679 -->
Fields — Form interview report:
<!-- DOCX_TABLE_048 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate | Reference | Hiển thị | Candidate được báo cáo |
| 2 | Vacancy | Reference | Hiển thị | Vacancy đang xét |
| 3 | Tổng hợp các vòng | Danh sách | Tự động | Từng vòng kèm điểm và nhận xét đã chốt |
| 4 | Điểm tổng hợp | Số | Tự động | Theo công thức đã chốt, không nhập tay |
| 5 | Điểm mạnh | Text | Có | Tối đa 1000 ký tự |
| 6 | Điểm yếu và rủi ro | Text | Có | Ghi rõ rủi ro nếu tuyển |
| 7 | Khuyến nghị | Dropdown | Có | Chọn, Loại, Giữ, Cần thêm vòng |
| 8 | Chữ ký interviewer | Danh sách | Có | Từng người ký phần của mình |
| 9 | Ý kiến Line Manager | Text | Có | Đồng ý, cần thêm vòng, loại kèm lý do |
| 10 | Quyết định Management | Dropdown | Có | Chọn đi tiếp, Loại, Giữ |
| 11 | Lý do quyết định | Text | Có | Bắt buộc, tối đa 1000 ký tự |
| 12 | Người chốt report | Reference | Tự động | HR chốt sau khi đủ chữ ký |
| 13 | Khóa report | Checkbox | Tự động | Khóa sau quyết định Management |
| 14 | Thời điểm quyết định | Ngày giờ | Tự động | Ghi nhận để tính SLA |
<!-- DOCX_P0680 -->
Workflow: HR và Interviewers lập, Line Manager cho ý kiến, Management quyết định cuối.
<!-- DOCX_P0681 -->
Ràng buộc chính: report chỉ chốt khi đủ chữ ký theo cấu hình. Điểm tổng hợp do hệ thống tính, cấm nhập tay. Quyết định Management luôn có lý do và khóa report sau khi quyết.
<!-- DOCX_P0682 -->
### Generate Offer Letter và salary proposal (permission)
<!-- DOCX_P0683 -->
Giải thích: Hệ thống sinh Offer Letter và salary proposal từ template dùng dữ liệu đã duyệt (position, lương, phụ cấp, ngày bắt đầu, thử việc, điều khoản). Salary proposal là dữ liệu hạn chế, chỉ người có quyền mới được xem và sửa.
<!-- DOCX_P0684 -->
Mô tả
<!-- DOCX_P0685 -->
Actor: HR Recruiter (chuẩn bị), HR Manager (review), Line Manager (xác nhận), Management (phê duyệt)
<!-- DOCX_P0686 -->
Trigger: Candidate có quyết định chọn đi tiếp offer.
<!-- DOCX_P0687 -->
Điều kiện trước: Report đã chốt với quyết định chọn. Template offer theo company và loại nhân sự đã có.
<!-- DOCX_P0688 -->
Luồng chính:
<!-- DOCX_P0689 -->
HR chọn candidate và vacancy, chọn template offer theo company, ngôn ngữ, loại nhân sự.
<!-- DOCX_P0690 -->
Hệ thống điền tự động position, đơn vị, ngày bắt đầu, thử việc, lương, phụ cấp từ dữ liệu đã duyệt.
<!-- DOCX_P0691 -->
HR nhập salary proposal (mức đề xuất, cơ sở, so sánh range) trong khu vực phân quyền.
<!-- DOCX_P0692 -->
Hệ thống kiểm tra mức đề xuất so với range và ngân sách, vượt thì cảnh báo.
<!-- DOCX_P0693 -->
HR Manager review nội dung và mức đề xuất.
<!-- DOCX_P0694 -->
Trình duyệt theo 5.5.11, duyệt xong mới được gửi cho candidate.
<!-- DOCX_P0695 -->
Mỗi lần sửa sau duyệt thì sinh version mới, version cũ giữ nguyên.
<!-- DOCX_P0696 -->
Điều kiện sau: Offer ở trạng thái sẵn sàng gửi (hoặc đã gửi), version rõ ràng.
<!-- DOCX_P0697 -->
Ngoại lệ: Mức vượt range thì phải có lý do và phê duyệt vượt theo ngưỡng. Template thiếu điều khoản bắt buộc thì chặn sinh và báo cho HR Manager.
<!-- DOCX_P0698 -->
Ghi chú — cần khách hàng xác nhận: template offer chọn theo company, ngôn ngữ và loại nhân sự nào, từng mục lương phụ cấp tiền tệ ngày bắt đầu thử việc điều khoản lấy từ nguồn nào và ai được ghi đè, ranh giới giữa salary proposal trong tuyển dụng với lương và compensation chính thức là gì, và đàm phán sửa offer thì tạo version mới hay sửa draft cùng quy tắc so sánh các version.
<!-- DOCX_P0699 -->
Fields — Form Offer Letter và salary proposal:
<!-- DOCX_TABLE_049 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Offer Number | Chuỗi | Tự động | Mã offer duy nhất, sinh khi tạo |
| 2 | Candidate | Reference | Có | Candidate được offer, đã có quyết định chọn |
| 3 | Vacancy | Reference | Hiển thị | Vacancy liên quan để đối chiếu headcount |
| 4 | Template | Dropdown | Có | Theo company, ngôn ngữ, loại nhân sự |
| 5 | Position và đơn vị | Reference | Có | Lấy từ ER, Line Manager xác nhận |
| 6 | Ngày bắt đầu | Ngày | Có | Không được là ngày quá khứ so với ngày gửi |
| 7 | Thời gian thử việc | Chuỗi | Có | Theo policy loại nhân sự |
| 8 | Lương đề xuất | Tiền tệ | Có | Chỉ người có quyền lương được nhập và xem |
| 9 | Phụ cấp | Grid | Không | Từng khoản phụ cấp kèm mức và điều kiện |
| 10 | Cơ sở đề xuất | Text | Có | Căn cứ mức lương (range, thị trường, năng lực) |
| 11 | Điều khoản | Rich text | Có | Lấy từ template, được bổ sung điều khoản riêng |
| 12 | Người ký offer | Reference | Có | Người ký theo thẩm quyền đã chốt |
| 13 | Hạn phản hồi | Ngày | Có | Quá hạn thì offer sang Expired |
| 14 | Version | Số | Tự động | Bắt đầu từ 1, tăng mỗi lần sửa sau duyệt |
| 15 | Trạng thái offer | Enum | Tự động | Draft, Waiting Approval, Approved, Sent, Accepted, Rejected, Expired, Withdrawn, Rescinded |
| 16 | Người chuẩn bị | Reference | Tự động | Lưu để audit |
<!-- DOCX_P0700 -->
Workflow: HR chuẩn bị, HR Manager review, Line Manager xác nhận, Management phê duyệt theo 5.5.11.
<!-- DOCX_P0701 -->
Ràng buộc chính: offer chỉ sinh từ candidate đã có quyết định chọn. Salary proposal ẩn hoàn toàn với người không có quyền. Mọi version đều giữ lại, cấm sửa đè version đã gửi.
<!-- DOCX_P0702 -->
### Theo dõi Accepted, Rejected, Expired, Withdrawn
<!-- DOCX_P0703 -->
Giải thích: Theo dõi phản hồi cuối của candidate đối với offer đã gửi (chấp nhận, từ chối, hết hạn, rút lại) kèm lý do và bằng chứng. Đây là trạng thái cuối của offer và quyết định candidate đi tiếp pre-employment hay dừng.
<!-- DOCX_P0704 -->
Mô tả
<!-- DOCX_P0705 -->
Actor: HR Recruiter (ghi nhận), Candidate (phản hồi qua portal, ký số, email), Hệ thống (tự chuyển Expired)
<!-- DOCX_P0706 -->
Trigger: Candidate phản hồi, tới hạn offer, candidate rút, công ty thu hồi.
<!-- DOCX_P0707 -->
Điều kiện trước: Offer ở trạng thái Sent và còn hiệu lực (trừ Expired do hệ thống).
<!-- DOCX_P0708 -->
Luồng chính:
<!-- DOCX_P0709 -->
Candidate chấp nhận qua kênh đã chốt (portal, ký số, email có xác minh), HR ghi nhận kèm bằng chứng.
<!-- DOCX_P0710 -->
Hệ thống chuyển offer sang Accepted, candidate sang Accepted, mở chuỗi health check và pre-employment.
<!-- DOCX_P0711 -->
Candidate từ chối thì ghi lý do từ chối, offer sang Rejected, candidate quay lại pipeline hoặc đóng.
<!-- DOCX_P0712 -->
Quá hạn phản hồi thì hệ thống tự chuyển offer sang Expired và báo cho HR.
<!-- DOCX_P0713 -->
Candidate rút sau khi chấp nhận (withdraw) thì ghi lý do và thời điểm rút.
<!-- DOCX_P0714 -->
Công ty thu hồi offer (rescind) thì phải có phê duyệt và lý do pháp lý, headcount được giải phóng.
<!-- DOCX_P0715 -->
Mọi chuyển đổi đều gửi email theo ma trận và ghi audit.
<!-- DOCX_P0716 -->
Điều kiện sau: Offer ở một trạng thái cuối rõ ràng, headcount cập nhật tương ứng.
<!-- DOCX_P0717 -->
Ngoại lệ: Link ký hết hạn hoặc chữ ký lỗi thì gửi lại link mới và log lại. Candidate đổi ý sau khi từ chối thì phải mở lại có duyệt, không tự chuyển ngược.
<!-- DOCX_P0718 -->
Ghi chú — cần khách hàng xác nhận: candidate chấp nhận bằng kênh nào (portal, ký số, email hay hr ghi nhận) kèm xác minh danh tính, thứ tự ký, timestamp và bằng chứng, các trạng thái thu hồi offer, candidate từ chối, no-show và công ty hủy khác nhau thế nào về phê duyệt, lý do pháp lý, thông báo và giải phóng headcount, cùng quy tắc đàm phán lại sau khi đã chấp nhận.
<!-- DOCX_P0719 -->
Fields — Theo dõi phản hồi offer:
<!-- DOCX_TABLE_050 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Offer | Reference | Hiển thị | Offer đang theo dõi |
| 2 | Trạng thái offer | Enum | Tự động | Sent, Accepted, Rejected, Expired, Withdrawn, Rescinded |
| 3 | Kênh phản hồi | Enum | Có | Portal, ký số, email, HR ghi nhận |
| 4 | Bằng chứng chấp nhận | File | Có | File ký hoặc log xác minh khi Accepted |
| 5 | Thời điểm phản hồi | Ngày giờ | Tự động | Ghi nhận để đối chiếu hạn |
| 6 | Lý do từ chối hoặc rút | Dropdown + Text | Theo trường hợp | Bắt buộc với Rejected và Withdrawn |
| 7 | Lý do thu hồi | Text | Theo trường hợp | Bắt buộc với Rescinded, kèm phê duyệt |
| 8 | Người ghi nhận | Reference | Tự động | HR ghi nhận hoặc hệ thống tự chuyển Expired |
| 9 | Headcount sau offer | Hiển thị | Tự động | Giữ chỗ khi Accepted, giải phóng khi Rejected, Expired, Rescinded |
| 10 | Lịch sử offer | Danh sách | Tự động | Mọi version và phản hồi kèm thời điểm |
| 11 | Thông báo đã gửi | Checkbox | Tự động | Đánh dấu email đã gửi cho candidate và các bên |
| 12 | Mở lại sau từ chối | Dropdown | Theo trường hợp | Cần duyệt mới, không tự chuyển ngược |
<!-- DOCX_P0720 -->
Workflow: Ghi nhận phản hồi có hiệu lực ngay. Thu hồi offer (rescind) cần phê duyệt Management.
<!-- DOCX_P0721 -->
Ràng buộc chính: mỗi offer có đúng một trạng thái cuối tại một thời điểm. Chấp nhận phải có bằng chứng xác minh. Thu hồi offer phải có phê duyệt và lý do pháp lý.
<!-- DOCX_P0722 -->
### Health check (quyền medical riêng)
<!-- DOCX_P0723 -->
Giải thích: Candidate trúng tuyển thực hiện khám sức khỏe đầu vào. Hệ thống chỉ lưu lịch hẹn và trạng thái đạt hoặc không đạt cùng kết luận đủ điều kiện, không lưu chi tiết y tế nhạy cảm tràn lan, và chỉ người có quyền y tế mới được xem.
<!-- DOCX_P0724 -->
Mô tả
<!-- DOCX_P0725 -->
Actor: HR Recruiter (đặt lịch và theo dõi), Đơn vị y tế (khám và kết luận), HR Manager (xử lý fail), Candidate (đi khám)
<!-- DOCX_P0726 -->
Trigger: Offer sang Accepted.
<!-- DOCX_P0727 -->
Điều kiện trước: Offer đã Accepted. Đơn vị y tế và gói khám đã cấu hình.
<!-- DOCX_P0728 -->
Luồng chính:
<!-- DOCX_P0729 -->
HR tạo yêu cầu health check cho candidate (đơn vị khám, gói khám, hạn khám).
<!-- DOCX_P0730 -->
Gửi thông báo cho candidate gồm địa điểm, thời gian, giấy tờ cần mang.
<!-- DOCX_P0731 -->
Đơn vị y tế ghi nhận đã khám và kết luận đạt hoặc không đạt (kèm khuyến nghị).
<!-- DOCX_P0732 -->
Người có quyền y tế xem kết luận, HR chỉ thấy trạng thái đủ điều kiện hay không.
<!-- DOCX_P0733 -->
Đạt thì candidate đi tiếp checklist pre-employment.
<!-- DOCX_P0734 -->
Không đạt thì HR Manager xử lý theo quy tắc (giữ, cho khám lại, dừng tuyển) kèm phê duyệt.
<!-- DOCX_P0735 -->
Mọi bước đều ghi audit và thông báo cho các bên theo quyền.
<!-- DOCX_P0736 -->
Điều kiện sau: Candidate có kết luận health check rõ ràng.
<!-- DOCX_P0737 -->
Ngoại lệ: Candidate không đi khám quá hạn thì escalate và có thể dừng tuyển. Kết quả bất lợi thì có cơ chế khiếu nại và khám lại chờ xác nhận.
<!-- DOCX_P0738 -->
Ghi chú — cần khách hàng xác nhận: hệ thống lưu lịch hẹn và trạng thái hay cả kết quả y tế chi tiết, ai được xem từng mức (hr chỉ thấy đạt hay không đạt, ai thấy chi tiết), điều kiện đạt và không đạt là gì, khám không đạt thì giữ cho khám lại hay dừng tuyển kèm phê duyệt của ai, cùng cơ chế khiếu nại và khám lại.
<!-- DOCX_P0739 -->
Fields — Màn hình health check:
<!-- DOCX_TABLE_051 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate | Reference | Hiển thị | Candidate đi khám |
| 2 | Đơn vị khám | Dropdown | Có | Theo danh sách đơn vị y tế đã chốt |
| 3 | Gói khám | Dropdown | Có | Theo loại nhân sự và position |
| 4 | Ngày hẹn | Ngày | Có | Hạn khám, quá hạn thì escalate |
| 5 | Trạng thái khám | Enum | Tự động | Scheduled, Done, No-show, Overdue |
| 6 | Kết luận | Enum | Có | Đạt, Không đạt, Cần khám lại — người có quyền y tế nhập |
| 7 | Ghi chú y tế | Text | Theo trường hợp | Chỉ người có quyền y tế được xem |
| 8 | HR thấy | Enum | Tự động | Đủ điều kiện, Chưa đủ, Chờ — không lộ chi tiết y tế |
| 9 | Hướng xử lý fail | Dropdown + Text | Theo trường hợp | Giữ, khám lại, dừng tuyển kèm phê duyệt HR Manager |
| 10 | Người cập nhật | Reference | Tự động | Lưu để audit, phân biệt HR và đơn vị y tế |
| 11 | Thời điểm kết luận | Ngày giờ | Tự động | Ghi nhận để đối chiếu hạn onboard |
| 12 | Lịch sử khám | Danh sách | Tự động | Mọi lần hẹn và kết luận |
<!-- DOCX_P0740 -->
Workflow: HR tạo yêu cầu, đơn vị y tế kết luận, HR Manager xử lý trường hợp fail.
<!-- DOCX_P0741 -->
Ràng buộc chính: dữ liệu y tế chi tiết chỉ người có quyền y tế được xem. HR chỉ thấy trạng thái đủ điều kiện. Xử lý fail phải có phê duyệt và lý do.
<!-- DOCX_P0742 -->
### Generate pre-employment forms và gửi PIC
<!-- DOCX_P0743 -->
Giải thích: HR sinh các biểu mẫu pre-employment từ dữ liệu candidate và offer (tên, position, phòng ban, ngày bắt đầu, liên hệ) rồi gửi tới từng PIC chịu trách nhiệm. PIC nhận form đúng phần việc của mình, không thấy phần của PIC khác ngoài phạm vi cần thiết.
<!-- DOCX_P0744 -->
Mô tả
<!-- DOCX_P0745 -->
Actor: HR Recruiter (sinh và gửi), PIC checklist (nhận và thực hiện)
<!-- DOCX_P0746 -->
Trigger: Offer sang Accepted (hoặc health check đạt, theo cấu hình thứ tự).
<!-- DOCX_P0747 -->
Điều kiện trước: Candidate đã Accepted. Danh sách PIC và đầu việc đã cấu hình.
<!-- DOCX_P0748 -->
Luồng chính:
<!-- DOCX_P0749 -->
HR chọn candidate, hệ thống liệt kê các forms cần sinh theo checklist.
<!-- DOCX_P0750 -->
Hệ thống điền tự động tên, position, phòng ban, ngày bắt đầu, email, điện thoại từ hồ sơ.
<!-- DOCX_P0751 -->
HR kiểm tra và chốt từng form.
<!-- DOCX_P0752 -->
Hệ thống gửi form tới đúng PIC kèm hạn hoàn thành và hướng dẫn.
<!-- DOCX_P0753 -->
PIC xác nhận đã nhận, thực hiện và cập nhật bằng chứng tại 5.5.6.
<!-- DOCX_P0754 -->
Form quá hạn thì nhắc và escalate theo cấu hình.
<!-- DOCX_P0755 -->
Mọi lần sinh và gửi đều ghi audit.
<!-- DOCX_P0756 -->
Điều kiện sau: Mọi PIC đều nhận đúng form và hạn của mình.
<!-- DOCX_P0757 -->
Ngoại lệ: PIC đi vắng thì chuyển cho người thay thế theo cấu hình. Form sai dữ liệu nguồn thì HR thu hồi, sửa nguồn và sinh lại version mới.
<!-- DOCX_P0758 -->
Ghi chú — cần khách hàng xác nhận: danh mục pre-employment forms gồm những biểu mẫu nào, mỗi form gửi tới pic nào và hạn hoàn thành từng form là bao lâu, cùng quy tắc nhắc và escalate khi pic quá hạn và quyền riêng tư của task pre-employment đối với người ngoài cuộc.
<!-- DOCX_P0759 -->
Fields — Sinh và gửi forms:
<!-- DOCX_TABLE_052 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate | Reference | Hiển thị | Candidate trúng tuyển |
| 2 | Danh sách forms | Danh sách | Tự động | Các form cần sinh theo checklist |
| 3 | Tên nhân sự | Chuỗi | Tự động | Điền từ hồ sơ candidate |
| 4 | Position và phòng ban | Reference | Tự động | Điền từ offer đã duyệt |
| 5 | Ngày bắt đầu | Ngày | Tự động | Điền từ offer đã duyệt |
| 6 | Email và điện thoại | Liên hệ | Tự động | Điền từ hồ sơ candidate |
| 7 | PIC nhận | Reference | Có | Đúng PIC theo từng form |
| 8 | Hạn hoàn thành | Ngày | Có | Theo cấu hình từng đầu việc |
| 9 | Hướng dẫn thực hiện | Text | Không | Ghi rõ PIC cần làm gì và bằng chứng nào |
| 10 | Trạng thái gửi | Enum | Tự động | Draft, Sent, Received, Overdue, Done |
| 11 | Version form | Số | Tự động | Tăng khi sinh lại sau khi sửa nguồn |
| 12 | Người sinh | Reference | Tự động | HR thực hiện, lưu để audit |
<!-- DOCX_P0760 -->
Workflow: HR sinh và gửi, PIC xác nhận nhận. Không cần duyệt thêm.
<!-- DOCX_P0761 -->
Ràng buộc chính: form điền từ dữ liệu đã duyệt, không nhập tay đè khi chưa sửa nguồn. Mỗi form tới đúng PIC và có hạn hoàn thành. Sinh lại sau sửa nguồn thì tăng version.
<!-- DOCX_P0762 -->
### Checklist configurable (due date, evidence, completion)
<!-- DOCX_P0763 -->
Giải thích: Vận hành checklist pre-employment cấu hình được: từng đầu việc có PIC, hạn hoàn thành, bằng chứng yêu cầu, nhắc và escalate khi quá hạn, và quy tắc hoàn thành (tất cả bắt buộc hay cho phép miễn trừ có duyệt). Đây là bảng điều khiển để HR biết candidate đã sẵn sàng onboard hay chưa.
<!-- DOCX_P0764 -->
Mô tả
<!-- DOCX_P0765 -->
Actor: HR Recruiter (theo dõi), PIC (cập nhật), HR Manager (duyệt miễn trừ)
<!-- DOCX_P0766 -->
Trigger: Forms đã gửi tới PIC, tới hạn từng đầu việc.
<!-- DOCX_P0767 -->
Điều kiện trước: Checklist đã cấu hình cho loại nhân sự và company. Forms đã gửi.
<!-- DOCX_P0768 -->
Luồng chính:
<!-- DOCX_P0769 -->
HR mở checklist của candidate, xem từng đầu việc kèm PIC, hạn, trạng thái.
<!-- DOCX_P0770 -->
PIC cập nhật tiến độ và đính kèm bằng chứng (file, xác nhận, mã số).
<!-- DOCX_P0771 -->
Đầu việc đủ bằng chứng thì PIC đánh hoàn thành, HR xác nhận.
<!-- DOCX_P0772 -->
Đầu việc quá hạn thì hệ thống nhắc PIC và escalate cho HR.
<!-- DOCX_P0773 -->
Đầu việc không áp dụng thì PIC đề xuất miễn trừ kèm lý do, HR Manager duyệt.
<!-- DOCX_P0774 -->
Mọi đầu việc bắt buộc xong (hoặc miễn trừ đã duyệt) thì checklist sang Completed.
<!-- DOCX_P0775 -->
Checklist Completed là một điều kiện để hand-off tại 5.5.8.
<!-- DOCX_P0776 -->
Điều kiện sau: Checklist ở trạng thái rõ ràng (In Progress, Overdue, Completed, Waived một phần).
<!-- DOCX_P0777 -->
Ngoại lệ: PIC không cập nhật thì HR cập nhật hộ có ghi rõ người cập nhật hộ. Bằng chứng sai thì trả về PIC làm lại.
<!-- DOCX_P0778 -->
Ghi chú — cần khách hàng xác nhận: checklist gồm những đầu việc nào theo từng loại nhân sự và company, pic của từng đầu việc là ai, hạn hoàn thành và bằng chứng yêu cầu của từng đầu việc là gì, quy tắc nhắc và escalate khi quá hạn, và checklist được coi là hoàn thành khi tất cả bắt buộc xong hay cho phép miễn trừ có duyệt.
<!-- DOCX_P0779 -->
Fields — Checklist pre-employment:
<!-- DOCX_TABLE_053 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Đầu việc | Chuỗi | Có | Tên đầu việc theo cấu hình |
| 2 | PIC | Reference | Có | Người chịu trách nhiệm đầu việc |
| 3 | Hạn hoàn thành | Ngày | Có | Theo cấu hình từng đầu việc |
| 4 | Bằng chứng yêu cầu | Danh sách | Có | Loại bằng chứng phải có (file, mã số, xác nhận) |
| 5 | Bằng chứng đã nộp | File | Theo trường hợp | PIC đính kèm khi cập nhật |
| 6 | Trạng thái đầu việc | Enum | Tự động | Pending, In Progress, Submitted, Verified, Overdue, Waived |
| 7 | Miễn trừ | Checkbox + Lý do | Theo trường hợp | Cần HR Manager duyệt |
| 8 | Người cập nhật | Reference | Tự động | PIC hoặc HR cập nhật hộ (ghi rõ) |
| 9 | Thời điểm cập nhật | Ngày giờ | Tự động | Ghi nhận để đối chiếu hạn |
| 10 | Nhắc và escalate | Hiển thị | Tự động | Lịch nhắc và cấp escalate đã cấu hình |
| 11 | Trạng thái checklist | Enum | Tự động | In Progress, Overdue, Completed |
| 12 | Người chốt checklist | Reference | Có | HR chốt khi đủ điều kiện hoàn thành |
<!-- DOCX_P0780 -->
Workflow: PIC cập nhật, HR xác nhận, HR Manager duyệt miễn trừ.
<!-- DOCX_P0781 -->
Ràng buộc chính: đầu việc bắt buộc phải có bằng chứng mới được hoàn thành. Miễn trừ phải có duyệt. Checklist chưa Completed thì chưa được hand-off (trừ ngoại lệ đã duyệt).
<!-- DOCX_P0782 -->
### Thu thập required docs
<!-- DOCX_P0783 -->
Giải thích: Thu thập và kiểm tra hồ sơ bắt buộc của candidate (ảnh, giấy tờ tùy thân, mã số thuế, mã bảo hiểm xã hội, liên hệ khẩn cấp, người phụ thuộc giảm trừ thuế và các giấy tờ khác) kèm kiểm tra đủ, đúng, còn hiệu lực trước khi hand-off.
<!-- DOCX_P0784 -->
Mô tả
<!-- DOCX_P0785 -->
Actor: PIC (thu), HR Recruiter (kiểm tra), Candidate (cung cấp)
<!-- DOCX_P0786 -->
Trigger: Checklist yêu cầu hồ sơ, candidate nộp từng giấy tờ.
<!-- DOCX_P0787 -->
Điều kiện trước: Danh mục required docs đã cấu hình theo loại nhân sự. Candidate đã Accepted.
<!-- DOCX_P0788 -->
Luồng chính:
<!-- DOCX_P0789 -->
Hệ thống liệt kê required docs cho candidate (ảnh, ID, mã số thuế, mã BHXH, liên hệ khẩn cấp, người phụ thuộc và các mục khác).
<!-- DOCX_P0790 -->
Candidate nộp từng giấy tờ (bản scan hoặc bản giấy được số hóa).
<!-- DOCX_P0791 -->
PIC kiểm tra đủ, đúng loại, còn hiệu lực, thông tin khớp với hồ sơ.
<!-- DOCX_P0792 -->
Thiếu hoặc sai thì trả về candidate bổ sung kèm hướng dẫn cụ thể.
<!-- DOCX_P0793 -->
Đủ và đúng thì PIC đánh đạt và đính kèm bằng chứng vào checklist.
<!-- DOCX_P0794 -->
Thông tin người phụ thuộc ghi rõ để phục vụ giảm trừ thuế sau này.
<!-- DOCX_P0795 -->
Toàn bộ docs sẵn sàng thì đầu việc hồ sơ trên checklist sang Verified.
<!-- DOCX_P0796 -->
Điều kiện sau: Bộ hồ sơ bắt buộc đầy đủ và đã kiểm tra.
<!-- DOCX_P0797 -->
Ngoại lệ: Giấy tờ hết hạn thì yêu cầu cấp lại, cho nợ có thời hạn nếu được duyệt. Thông tin không khớp thì xác minh lại với candidate trước khi hand-off.
<!-- DOCX_P0798 -->
Ghi chú — cần khách hàng xác nhận: danh mục required docs đầy đủ gồm những giấy tờ nào theo từng loại nhân sự, giấy tờ nào được nợ và nợ tối đa bao lâu, thông tin người phụ thuộc cần chi tiết tới mức nào cho giảm trừ thuế, và ai là người xác minh cuối cùng trước khi hand-off.
<!-- DOCX_P0799 -->
Fields — Required docs:
<!-- DOCX_TABLE_054 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Ảnh | File | Có | Theo chuẩn ảnh hồ sơ đã chốt |
| 2 | Giấy tờ tùy thân | File | Có | Còn hiệu lực, thông tin khớp hồ sơ |
| 3 | Mã số thuế | Chuỗi | Có | Đúng định dạng mã số thuế |
| 4 | Mã bảo hiểm xã hội | Chuỗi | Có | Đúng định dạng mã BHXH |
| 5 | Liên hệ khẩn cấp | Chuỗi + Điện thoại | Có | Tên và số điện thoại |
| 6 | Người phụ thuộc | Grid | Theo trường hợp | Tên, quan hệ, giấy tờ chứng minh để giảm trừ thuế |
| 7 | Giấy tờ khác | File | Theo cấu hình | Theo danh mục từng loại nhân sự |
| 8 | Trạng thái từng mục | Enum | Tự động | Missing, Submitted, Verified, Rejected, Deferred |
| 9 | Nợ hồ sơ | Checkbox + Hạn | Theo trường hợp | Cần duyệt, có hạn bổ sung |
| 10 | Người kiểm tra | Reference | Tự động | PIC kiểm tra, lưu để audit |
| 11 | Lý do trả về | Text | Theo trường hợp | Bắt buộc khi trả về để bổ sung |
| 12 | Thời điểm verified | Ngày giờ | Tự động | Ghi nhận khi đạt từng mục |
<!-- DOCX_P0800 -->
Workflow: PIC thu và kiểm tra, HR xác nhận đạt. Cho nợ cần duyệt.
<!-- DOCX_P0801 -->
Ràng buộc chính: hand-off yêu cầu đủ docs bắt buộc hoặc nợ đã duyệt còn hạn. Giấy tờ hết hiệu lực không được chấp nhận. Thông tin docs phải khớp hồ sơ candidate.
<!-- DOCX_P0802 -->
### Candidate-to-employee hand-off
<!-- DOCX_P0803 -->
Giải thích: Khi candidate đáp ứng đủ điều kiện onboarding đã chốt, hệ thống dùng dữ liệu candidate và pre-employment để tạo employee draft kèm mapping rõ ràng từng nhóm (người, định danh, liên hệ, địa chỉ, ngân hàng và thuế, công việc, hợp đồng, tài liệu, mã nguồn). HR review trước khi chốt để không tạo trùng Employee ID, không mất nguồn gốc và không sao chép dữ liệu chưa có consent.
<!-- DOCX_P0804 -->
Mô tả
<!-- DOCX_P0805 -->
Actor: HR Recruiter (chuẩn bị), HR Manager (review), Hệ thống (tạo draft và sinh Employee ID)
<!-- DOCX_P0806 -->
Trigger: Offer Accepted, health check đạt, checklist Completed, docs đủ.
<!-- DOCX_P0807 -->
Điều kiện trước: Mọi điều kiện onboarding đã chốt đều đạt. Chưa tồn tại employee cho candidate này.
<!-- DOCX_P0808 -->
Luồng chính:
<!-- DOCX_P0809 -->
HR mở chức năng hand-off trên hồ sơ candidate đủ điều kiện.
<!-- DOCX_P0810 -->
Hệ thống kiểm tra candidate chưa từng hand-off và chưa tồn tại person hoặc employee trùng.
<!-- DOCX_P0811 -->
Hệ thống map từng nhóm (người, định danh, liên hệ, địa chỉ, ngân hàng và thuế, công việc, hợp đồng, tài liệu, mã nguồn application, offer, checklist) sang employee draft.
<!-- DOCX_P0812 -->
Field và attachment chưa có consent thì tự loại khỏi draft kèm cảnh báo.
<!-- DOCX_P0813 -->
Field bắt buộc của employee còn thiếu thì HR bổ sung trực tiếp trên draft.
<!-- DOCX_P0814 -->
Sinh Employee ID đúng thời điểm đã chốt, kiểm tra không trùng.
<!-- DOCX_P0815 -->
HR Manager review toàn bộ mapping, duyệt thì employee draft chính thức đi tiếp onboarding ở Staff Management.
<!-- DOCX_P0816 -->
Sau khi employee draft được HR Manager duyệt, hệ thống tự tạo yêu cầu cấp user trung tâm EAP và SSO cho nhân sự mới.
<!-- DOCX_P0817 -->
EAP đồng bộ user, cấp tài khoản SSO và phân quyền ứng dụng theo position, đơn vị và ngày bắt đầu.
<!-- DOCX_P0818 -->
HR xác nhận user đã active trên EAP/SSO, gắn mã user vào employee draft trước khi chuyển sang onboarding.
<!-- DOCX_P0819 -->
Điều kiện sau: Employee draft sẵn sàng onboard, giữ đầy đủ nguồn gốc.
<!-- DOCX_P0820 -->
Ngoại lệ: Phát hiện person hoặc employee trùng thì chuyển sang luồng link và đối chiếu, không tạo mới. Hand-off lỗi dở chừng thì retry an toàn, không tạo trùng khi chạy lại.
<!-- DOCX_P0821 -->
Ghi chú (bổ sung V2) — Cần khách hàng xác nhận thứ tự tạo employee và cấp user trung tâm EAP/SSO, ai approve cấp user và xử lý khi EAP đồng bộ lỗi.
<!-- DOCX_P0822 -->
Ghi chú — cần khách hàng xác nhận: thời điểm candidate được convert thành employee là khi nào, mapping chi tiết từng nhóm (người, định danh, liên hệ, địa chỉ, ngân hàng và thuế, công việc, hợp đồng, tài liệu, mã nguồn) gồm field nào và field nào bắt buộc bổ sung, employee id sinh lúc nào theo quy tắc nào, khi candidate đã tồn tại person hoặc employee và khi retry sau lỗi dở chừng thì link và chống trùng thế nào, và ngày bắt đầu, công ty, position đổi sau accepted offer có cần sửa offer, duyệt lại và cập nhật requisition, headcount, onboarding không.
<!-- DOCX_P0823 -->
Fields: — Màn hình hand-off:
<!-- DOCX_TABLE_055 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate nguồn | Reference | Hiển thị | Candidate đủ điều kiện hand-off |
| 2 | Điều kiện onboarding | Danh sách | Tự động | Accepted, health đạt, checklist xong, docs đủ — tick đủ mới cho hand-off |
| 3 | Mapping người | Hiển thị | Tự động | Họ tên, ngày sinh, giới tính, quốc tịch sang person |
| 4 | Mapping định danh | Hiển thị | Tự động | Giấy tờ tùy thân, mã số thuế, mã BHXH |
| 5 | Mapping liên hệ và địa chỉ | Hiển thị | Tự động | Email, điện thoại, địa chỉ, liên hệ khẩn cấp |
| 6 | Mapping ngân hàng và thuế | Hiển thị | Theo trường hợp | Tài khoản, người phụ thuộc giảm trừ |
| 7 | Mapping công việc | Hiển thị | Tự động | Position, đơn vị, ngày bắt đầu, loại nhân sự |
| 8 | Mapping hợp đồng | Hiển thị | Theo trường hợp | Loại hợp đồng, thử việc, điều khoản chính |
| 9 | Mapping tài liệu | Hiển thị | Tự động | Docs nào được mang sang, docs nào bị loại do thiếu consent |
| 10 | Mã nguồn giữ lại | Reference | Tự động | Application, offer, checklist nguồn để truy vết |
| 11 | Employee ID | Chuỗi | Tự động | Sinh đúng thời điểm đã chốt, kiểm tra không trùng |
| 12 | Field bổ sung | Nhập tay | Theo trường hợp | Field bắt buộc của employee còn thiếu |
| 13 | Người review | Reference | Có | HR Manager review trước khi chốt |
| 14 | Trạng thái hand-off | Enum | Tự động | Ready, In Progress, Done, Failed, Linked (trùng đã link) |
| 15 | Log hand-off | Danh sách | Tự động | Mọi bước map, review, sinh ID kèm người và thời điểm |
| 16 | Cảnh báo consent | Hiển thị | Tự động | Liệt kê dữ liệu bị loại do thiếu consent |
<!-- DOCX_P0824 -->
Workflow:
<!-- DOCX_P0825 -->
Workflow: HR chuẩn bị, hệ thống tạo draft, HR Manager review và duyệt.
<!-- DOCX_P0826 -->
Ràng buộc chính:
<!-- DOCX_P0827 -->
Ràng buộc chính: không sao chép dữ liệu chưa có consent. Không tạo trùng Employee ID, chạy lại sau lỗi cũng không tạo trùng. Nguồn gốc application, offer, checklist luôn giữ để truy vết. Chưa review thì chưa đi tiếp onboarding.
<!-- DOCX_P0828 -->
### Xem timeline candidate
<!-- DOCX_P0829 -->
Giải thích: Xem toàn trình của candidate trên một trục thời gian (từ nộp hồ sơ, sàng lọc, phỏng vấn, offer, health check, checklist tới hand-off) kèm người thực hiện và thời điểm từng bước. Timeline giúp HR trả lời ứng viên và kiểm toán nhanh mà không phải mở từng màn hình.
<!-- DOCX_P0830 -->
Mô tả
<!-- DOCX_P0831 -->
Actor: HR Recruiter, HR Manager, Line Manager (vacancy mình)
<!-- DOCX_P0832 -->
Trigger: Mở tab timeline trên hồ sơ candidate.
<!-- DOCX_P0833 -->
Điều kiện trước: Người xem có quyền xem candidate. Dữ liệu nhạy cảm trên timeline ẩn theo quyền tại 4.5.9.
<!-- DOCX_P0834 -->
Luồng chính:
<!-- DOCX_P0835 -->
Mở hồ sơ candidate, chọn tab timeline.
<!-- DOCX_P0836 -->
Xem các mốc theo thứ tự thời gian (nộp hồ sơ, chuyển trạng thái, phỏng vấn, report, offer, phản hồi, health check, checklist, hand-off).
<!-- DOCX_P0837 -->
Bấm vào mốc để xem chi tiết (người làm, lý do, file liên quan).
<!-- DOCX_P0838 -->
Lọc mốc theo nhóm (pipeline, interview, offer, pre-employment, liên hệ).
<!-- DOCX_P0839 -->
Xuất timeline ra file khi cần báo cáo.
<!-- DOCX_P0840 -->
Điều kiện sau: Người xem nắm toàn trình, không thay đổi dữ liệu.
<!-- DOCX_P0841 -->
Ngoại lệ: Mốc chứa dữ liệu nhạy cảm thì người không có quyền chỉ thấy tên mốc, không thấy chi tiết.
<!-- DOCX_P0842 -->
Fields — Timeline (xem):
<!-- DOCX_TABLE_056 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Mốc thời gian | Ngày giờ | Tự động | Sắp xếp tăng dần |
| 2 | Nhóm mốc | Enum | Tự động | Pipeline, interview, offer, pre-employment, liên hệ |
| 3 | Tên mốc | Chuỗi | Tự động | Mô tả ngắn sự kiện |
| 4 | Người thực hiện | Reference | Tự động | Ai làm bước đó |
| 5 | Chi tiết | Hiển thị | Theo quyền | Lý do, điểm, file — ẩn nhạy cảm theo quyền |
| 6 | Lọc nhóm | Dropdown | Không | Lọc mốc theo nhóm |
| 7 | Link chi tiết | Reference | Tự động | Nhảy tới màn hình gốc của mốc |
| 8 | Xuất timeline | Nút | Không | Xuất ra file để báo cáo |
| 9 | Mốc bị ẩn | Hiển thị | Tự động | Đánh dấu mốc bị ẩn chi tiết do quyền |
| 10 | Tổng thời gian | Hiển thị | Tự động | Số ngày từ nộp hồ sơ tới hiện tại |
<!-- DOCX_P0843 -->
Workflow: Không cần duyệt — chỉ xem.
<!-- DOCX_P0844 -->
Ràng buộc chính: timeline tổng hợp từ dữ liệu thật, không nhập tay. Chi tiết nhạy cảm ẩn theo quyền. Mọi mốc đều có người và thời điểm.
<!-- DOCX_P0845 -->
### Duyệt Offer
<!-- DOCX_P0846 -->
Giải thích: Các cấp duyệt offer theo ngưỡng (HR Manager review, Line Manager xác nhận, Management phê duyệt). Offer chỉ được gửi cho candidate sau khi qua đủ cấp. Vượt range hoặc ngân sách thì phải có phê duyệt vượt riêng.
<!-- DOCX_P0847 -->
Mô tả
<!-- DOCX_P0848 -->
Actor: HR Manager, Line Manager, DGM và GM (theo ngưỡng)
<!-- DOCX_P0849 -->
Trigger: Offer ở trạng thái chờ duyệt, approver nhận email.
<!-- DOCX_P0850 -->
Điều kiện trước: Offer đã chuẩn bị đầy đủ. Approver không phải là người chuẩn bị offer đó.
<!-- DOCX_P0851 -->
Luồng chính:
<!-- DOCX_P0852 -->
Mở danh sách offer chờ duyệt, lọc theo vacancy, grade, mức đề xuất.
<!-- DOCX_P0853 -->
Mở chi tiết offer, salary proposal (nếu có quyền), report phỏng vấn, range và ngân sách.
<!-- DOCX_P0854 -->
HR Manager review nội dung và mức, cho qua hoặc trả về.
<!-- DOCX_P0855 -->
Line Manager xác nhận position, ngày bắt đầu, đơn vị.
<!-- DOCX_P0856 -->
Management phê duyệt theo ngưỡng grade, amount, budget variance.
<!-- DOCX_P0857 -->
Duyệt cuối thì offer sang Approved, được phép gửi candidate.
<!-- DOCX_P0858 -->
Từ chối hoặc trả về thì ghi lý do bắt buộc, HR sửa và trình lại version mới.
<!-- DOCX_P0859 -->
Điều kiện sau: Offer Approved sẵn sàng gửi, hoặc trả về có lý do rõ ràng.
<!-- DOCX_P0860 -->
Ngoại lệ: Người chuẩn bị trùng với approver thì hệ thống chặn (maker-checker). Vượt ngưỡng mà thiếu phê duyệt vượt thì chặn gửi.
<!-- DOCX_P0861 -->
Ghi chú — cần khách hàng xác nhận: routing duyệt offer theo grade, mức tiền và budget variance cụ thể thế nào, maker-checker áp dụng ra sao khi recruiter hoặc hiring manager trùng approver và xung đột lợi ích xử lý thế nào, cùng ngưỡng nào thì dgm duyệt là đủ và ngưỡng nào phải tới gm.
<!-- DOCX_P0862 -->
Fields — Màn hình duyệt offer:
<!-- DOCX_TABLE_057 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Offer Number | Chuỗi | Hiển thị | Định danh offer đang duyệt |
| 2 | Candidate và vacancy | Reference | Hiển thị | Đối chiếu người và nhu cầu |
| 3 | Report phỏng vấn | Reference | Hiển thị | Căn cứ quyết định chọn |
| 4 | Salary proposal | Tiền tệ | Theo quyền | Chỉ người có quyền lương mới thấy |
| 5 | Range và ngân sách | Hiển thị | Hiển thị | Đối chiếu mức đề xuất |
| 6 | Quyết định | Dropdown | Có | Duyệt, Từ chối, Trả về |
| 7 | Lý do | Text | Theo trường hợp | Bắt buộc khi Từ chối hoặc Trả về |
| 8 | Phê duyệt vượt | Checkbox + Text | Theo trường hợp | Khi vượt range, ghi lý do vượt |
| 9 | Người duyệt | Reference | Tự động | Ghi thực tế, gồm cả ủy quyền |
| 10 | Thời điểm duyệt | Ngày giờ | Tự động | Ghi nhận để tính SLA |
| 11 | Cấp duyệt hiện tại | Enum | Tự động | HR Manager, Line Manager, Management |
| 12 | Trạng thái sau duyệt | Enum | Tự động | Chuyển theo quyết định và cấp |
<!-- DOCX_P0863 -->
Workflow: HR Manager review, Line Manager xác nhận, Management phê duyệt theo ngưỡng.
<!-- DOCX_P0864 -->
Ràng buộc chính: maker-checker bắt buộc, người chuẩn bị không tự duyệt. Offer chỉ được gửi sau khi qua đủ cấp. Mọi từ chối và trả về đều có lý do.
<!-- DOCX_P0865 -->
### Kết thúc candidate
<!-- DOCX_P0866 -->
Giải thích: Kết thúc hồ sơ candidate khi hoàn tất (đã Hired) hoặc dừng (bị loại cuối, rút, hết hạn, blacklist) để pipeline sạch và báo cáo đúng. Kết thúc không xóa dữ liệu mà chuyển trạng thái cuối kèm lý do.
<!-- DOCX_P0867 -->
Mô tả
<!-- DOCX_P0868 -->
Actor: HR Recruiter (đóng), HR Manager (đóng blacklist và ngoại lệ)
<!-- DOCX_P0869 -->
Trigger: Candidate đã Hired, bị loại cuối, rút hồ sơ, hết hạn, requisition kết thúc.
<!-- DOCX_P0870 -->
Điều kiện trước: Không còn interview, offer hay checklist đang dở (trừ khi kết thúc theo requisition bị hủy thì xử lý cùng lúc).
<!-- DOCX_P0871 -->
Luồng chính:
<!-- DOCX_P0872 -->
Mở hồ sơ cần kết thúc (close), xem trạng thái và việc đang dở.
<!-- DOCX_P0873 -->
Chọn trạng thái cuối (Hired, Rejected, Withdrawn, Expired, Blacklisted).
<!-- DOCX_P0874 -->
Nhập lý do bắt buộc, tách lý do nội bộ và gửi candidate.
<!-- DOCX_P0875 -->
Xác nhận, hệ thống chuyển trạng thái và dừng mọi nhắc việc của hồ sơ.
<!-- DOCX_P0876 -->
Gửi email cho candidate khi cấu hình yêu cầu.
<!-- DOCX_P0877 -->
Hồ sơ đã kết thúc vẫn xem và báo cáo được, retention chạy theo policy.
<!-- DOCX_P0878 -->
Điều kiện sau: Hồ sơ ở trạng thái cuối, pipeline của vacancy cập nhật.
<!-- DOCX_P0879 -->
Ngoại lệ: Đóng nhầm thì mở lại có duyệt và ghi audit, không sửa lịch sử. Blacklist cần HR Manager duyệt và có thời hạn.
<!-- DOCX_P0880 -->
Fields — Dialog đóng candidate:
<!-- DOCX_TABLE_058 -->
| STT | Field | Kiểu | Bắt buộc | Mô tả / Ràng buộc |
| --- | --- | --- | --- | --- |
| 1 | Candidate | Reference | Hiển thị | Hồ sơ sắp đóng |
| 2 | Trạng thái cuối | Dropdown | Có | Hired, Rejected, Withdrawn, Expired, Blacklisted |
| 3 | Lý do nội bộ | Dropdown + Text | Có | Bắt buộc, phục vụ báo cáo |
| 4 | Lý do gửi candidate | Text | Theo trường hợp | Soạn riêng khi cần thông báo |
| 5 | Thời hạn blacklist | Ngày | Theo trường hợp | Bắt buộc với Blacklisted |
| 6 | Việc đang dở | Danh sách | Tự động | Cảnh báo interview, offer, checklist chưa xong |
| 7 | Xác nhận dừng việc dở | Checkbox | Có | HR xác nhận đã xử lý việc đang dở |
| 8 | Người đóng | Reference | Tự động | Lưu để audit |
| 9 | Thời điểm đóng | Ngày giờ | Tự động | Ghi nhận để tính aging và retention |
| 10 | Mở lại | Dropdown | Theo trường hợp | Cần duyệt khi mở lại hồ sơ đã đóng |
<!-- DOCX_P0881 -->
Workflow: Blacklist và mở lại cần HR Manager duyệt.
<!-- DOCX_P0882 -->
Ràng buộc chính: đóng luôn có lý do. Không xóa dữ liệu khi kết thúc. Mở lại phải có duyệt và ghi audit.
<!-- DOCX_P0883 -->
## Business Rules
<!-- DOCX_TABLE_059 -->
| Rule | Chi tiết |
| --- | --- |
| Report khóa sau quyết | Interview report chốt chữ ký, Management quyết xong thì khóa, điểm hệ thống tính cấm nhập tay |
| Panel ký đủ | Report chỉ chốt khi đủ chữ ký theo cấu hình, ý kiến thiểu số ghi kèm |
| Offer từ quyết chọn | Offer chỉ sinh cho candidate đã có quyết định chọn, template theo company, ngôn ngữ, loại nhân sự |
| Salary phân quyền | Salary proposal chỉ người có quyền lương được xem và sửa, bản gửi candidate loại nội dung mật |
| Version offer | Sửa sau duyệt thì sinh version mới, giữ mọi version cũ và PDF tương ứng |
| Duyệt đủ cấp | Offer qua HR Manager review, Line Manager xác nhận, Management phê duyệt theo ngưỡng mới được gửi |
| Maker-checker | Người chuẩn bị offer không tự duyệt, xung đột lợi ích chờ xử lý theo quy tắc đã chốt |
| Hạn offer | Offer có hạn phản hồi, quá hạn hệ thống tự chuyển Expired và báo HR |
| Chấp nhận có bằng chứng | Accepted phải có bằng chứng xác minh qua kênh đã chốt, link lỗi thì cấp lại có log |
| Thu hồi có duyệt | Rescind offer cần phê duyệt Management và lý do pháp lý, headcount giải phóng tương ứng |
| Health quyền riêng | Chi tiết y tế chỉ người có quyền y tế xem, HR chỉ thấy đủ điều kiện hay không |
| Fail có hướng xử lý | Health không đạt thì HR Manager quyết giữ, khám lại hay dừng tuyển kèm phê duyệt |
| Forms đúng PIC | Mỗi pre-employment form tới đúng PIC kèm hạn, sinh lại sau sửa nguồn thì tăng version |
| Checklist hoàn thành | Đầu việc bắt buộc phải có bằng chứng, miễn trừ cần duyệt, chưa Completed thì chưa hand-off |
| Docs đủ mới hand-off | Required docs phải đủ hoặc nợ đã duyệt còn hạn, giấy tờ hết hiệu lực không chấp nhận |
| Hand-off giữ nguồn | Giữ nguồn gốc application, offer, checklist, loại dữ liệu thiếu consent, không tạo trùng Employee ID |
| Timeline từ dữ liệu thật | Timeline tổng hợp tự động, chi tiết nhạy cảm ẩn theo quyền |
| Đóng có lý do | Đóng candidate luôn có lý do, không xóa dữ liệu, mở lại cần duyệt |
| Email tách nội bộ | Email candidate không chứa đánh giá nội bộ và salary nội bộ |
| Lưu trữ và kiểm toán | Scorecard, quyết định, offer versions, chữ ký, kết quả checks, mapping hand-off giữ theo kỳ đã chốt, export cần quyền |
| Đổi sau accepted | Ngày bắt đầu, công ty, position đổi sau accepted thì sửa offer, duyệt lại, cập nhật requisition, headcount, onboarding |
<!-- DOCX_P0884 -->
Ghi chú — cần khách hàng xác nhận: toàn bộ các điểm còn mở gồm cấu hình vòng và tiêu chí chấm cùng công thức tổng hợp, routing duyệt offer theo grade và budget, template và chữ ký offer, kênh chấp nhận và bằng chứng ký, xử lý health fail và khiếu nại, checklist pic hạn bằng chứng và escalate, mapping hand-off và thời điểm sinh employee id, link chống trùng khi retry, cập nhật khi đổi sau accepted, kỳ lưu trữ kiểm toán và legal hold, cùng golden cases gồm panel mâu thuẫn, thiếu chấm, sửa offer sau gửi, link ký hết hạn, background fail, đổi ngày bắt đầu và convert trùng person với kết quả mong đợi từng case.
<!-- DOCX_P0885 -->
## Ma trận Email thông báo
<!-- DOCX_TABLE_060 -->
| Sự kiện | To | CC |
| --- | --- | --- |
| Trình report lên Line Manager | Line Manager | HR Recruiter, Interviewers |
| Trình lên Management | DGM rồi GM | HR Manager, HR Recruiter, Line Manager |
| Quyết định chọn | HR Recruiter | HR Manager, Line Manager |
| Quyết định loại | HR Recruiter | HR Manager |
| Offer chờ duyệt | Cấp duyệt tiếp theo | HR Recruiter, các cấp đã duyệt |
| Offer Approved | HR Recruiter | HR Manager, Line Manager |
| Gửi offer | Candidate | HR Recruiter |
| Candidate Accepted | HR Recruiter | HR Manager, Line Manager |
| Candidate từ chối, hết hạn, rút | HR Recruiter | HR Manager |
| Thu hồi offer | Candidate và HR Manager | Management, Line Manager |
| Health check đạt | HR Recruiter | HR Manager |
| Health check fail | HR Manager | HR Recruiter |
| Form tới PIC | PIC | HR Recruiter |
| Checklist quá hạn | PIC | HR Recruiter, HR Manager |
| Checklist Completed | HR Recruiter | HR Manager, Line Manager |
| Hand-off xong | HR Manager | HR Recruiter, Line Manager |
<!-- DOCX_P0886 -->
## Báo cáo
<!-- DOCX_TABLE_061 -->
| STT | Báo cáo | Người xem | Nội dung |
| --- | --- | --- | --- |
| 1 | Selection theo vacancy | HR, Line Manager (vacancy mình), Management | Report, quyết định, tỉ lệ chọn loại |
| 2 | Offer pipeline | HR Manager, Management | Offer theo trạng thái, aging, tỉ lệ chấp nhận |
| 3 | Health check | HR (trạng thái), quyền y tế (chi tiết) | Lịch, trạng thái đạt, fail và hướng xử lý |
| 4 | Pre-employment checklist | HR, PIC (phần mình) | Tiến độ từng đầu việc, quá hạn, miễn trừ |
| 5 | Hand-off | HR Manager | Draft đã tạo, mapping, Employee ID, lỗi retry |
| 6 | Xuất Offer PDF | Theo quyền | File PDF theo version đã chốt tại 5.5.10 |
<!-- DOCX_P0887 -->
## Thiết lập (Settings)
<!-- DOCX_TABLE_062 -->
| STT | Chức năng | Người thao tác | Mô tả |
| --- | --- | --- | --- |
| 1 | Vòng selection và scorecard | HR Manager | Vòng, tiêu chí, trọng số, thang điểm, công thức tổng hợp |
| 2 | Template Offer Letter | HR Manager | Mẫu theo company, ngôn ngữ, loại nhân sự, có version |
| 3 | Ngưỡng duyệt offer | HR Manager | Routing theo grade, amount, budget variance, maker-checker |
| 4 | Gói health check | HR Manager | Gói khám theo loại nhân sự, đơn vị y tế, quy tắc fail |
| 5 | Checklist pre-employment | HR Manager | Đầu việc, PIC, hạn, bằng chứng, nhắc, escalate, quy tắc hoàn thành |
| 6 | Required docs | HR Manager | Danh mục giấy tờ theo loại nhân sự, quy tắc nợ và hiệu lực |
| 7 | Mapping hand-off | HR Manager | Mapping từng nhóm sang employee, thời điểm sinh Employee ID |
| 8 | Template email | HR Manager | Mẫu theo sự kiện selection, offer, pre-employment, có version |
| 9 | Quyền y tế và lương | Admin | Ai xem chi tiết y tế, ai xem và sửa salary proposal |
<!-- DOCX_P0888 -->
## Phụ thuộc
<!-- DOCX_P0889 -->
Approval, notification, attachment. Employee schema, Employee ID, organization, position (M02 dùng chung). Candidate và pipeline từ M03.02. Requisition và headcount từ M03.01 để đối chiếu khi hand-off. Đơn vị y tế ngoài hệ thống cho health check. Onboarding ở Staff Management nhận employee draft. Audit trail cho mọi report, quyết định, offer version, chữ ký, health, checklist, hand-off.
