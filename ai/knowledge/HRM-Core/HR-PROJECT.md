---
id: "HR-PROJECT"
title: "Tổng quan Yêu cầu Dự án HR"
owner: "Seleton-VN"
status: "APPROVED"
project: HRM-Core
---
# Full Projects Requirements V1 — Markdown source mirror

> This file is generated from the supplied external DOCX. The original DOCX is intentionally not stored in this repository; this Markdown mirror, provenance and versioned assets are the repository evidence.

- Source ID: `SRC-FULL-PROJECTS-REQ-V1`
- Origin: Project owner supplied project-level requirement; customer/contract origin to confirm
- Source filename: `Full Projects Requirements v1.docx`
- Original DOCX: external source under `Downloads/`; not stored in repo
- SHA-256: `d99c8831ba6bc8847f8ced27e16f7d737a4e4c020b0f5ae8314dfc8f68c12eb1`
- Top-level paragraphs: `1135`
- Top-level tables: `9`
- Embedded media files: `17`
- Image references: `18`
- Customer-confirmation markers: `30`
- Status: `Draft source / semantic reconciliation required`

## Embedded media

- [image1.png](assets-v1/image1.png)
- [image10.png](assets-v1/image10.png)
- [image11.png](assets-v1/image11.png)
- [image12.png](assets-v1/image12.png)
- [image13.png](assets-v1/image13.png)
- [image14.png](assets-v1/image14.png)
- [image15.png](assets-v1/image15.png)
- [image16.png](assets-v1/image16.png)
- [image17.png](assets-v1/image17.png)
- [image2.png](assets-v1/image2.png)
- [image3.png](assets-v1/image3.png)
- [image4.png](assets-v1/image4.png)
- [image5.png](assets-v1/image5.png)
- [image6.png](assets-v1/image6.png)
- [image7.png](assets-v1/image7.png)
- [image8.png](assets-v1/image8.png)
- [image9.png](assets-v1/image9.png)

## Document blocks

<!-- DOCX_P0001 -->
# SCOPE OF THE SERVICES
<!-- DOCX_P0003 -->
## Enterprise Application Platform (EAP)
<!-- DOCX_P0004 -->
### Definitions:
<!-- DOCX_P0005 -->
Organization Unit (OU): is a branch in Organization Chart. It is either a Department or a Group which belongs to a Department (e.g.: IT and HR OU are 2 groups belong to Administration Department and are defined as OU in this document and the application platform).
<!-- DOCX_P0006 -->
User group: is a group of similar users and is not necessarily bound to the boundaries of organization chart. Example would be HSE-External-Users group which consists of VSP users who need to be able to access HSE application but do not belong to HLHVJOC Org Chart.
<!-- DOCX_P0007 -->
### Main functions of Application Integration Platform
<!-- DOCX_P0008 -->
The required Application Integration Platform, here called Application Platform, is a base platform that mainly provides centralized authentication and identification functions to all other integrated applications.
<!-- DOCX_P0009 -->
Beside authenticating user, the platform also provides information about the logged users such as which department(s) they are in, which job titles and role in Organization chart they have.
<!-- DOCX_P0010 -->
The main functions of the application platform are listed below:
<!-- DOCX_P0011 -->
Organization Unit Management: define departments and groups (e.g.: HR, ADM groups) in organization chart.
<!-- DOCX_P0012 -->
User Management: centralized authentication, identification.
<!-- DOCX_P0013 -->
User Group Management: manage groups of similar users.
<!-- DOCX_P0014 -->
Applications Management: allow to register other applications to the platform, synchronize active user information and authorize user to specific applications.
<!-- DOCX_P0015 -->
Delegation Management: centrally manage authorizations for all registered applications to allow user to act on behalf of the other.
<!-- DOCX_P0016 -->
### Detailed Requirements
<!-- DOCX_P0017 -->
#### Organization Unit Management
<!-- DOCX_P0018 -->
Organization Units (OU) are defined in a structure as same as the company organization chart.
<!-- DOCX_P0019 -->
OU can be either Department or Group.
<!-- DOCX_P0020 -->
Departments can be organized in hierarchy structure with top department is Management, other departments are under Management department.
<!-- DOCX_P0021 -->
A department must have a manager (General Manager in the case of Management Department, Line Manager in the case of other Departments) and may have none or multiple deputy managers.
<!-- DOCX_P0022 -->
Group is an OU and belongs to a department. Group has 1 leader.
<!-- DOCX_P0023 -->
OU information is regularly sent to registered application via automatic synchronization and admin manual push.
<!-- DOCX_P0024 -->
Staff may belong to 1 or multiple departments. There must be a primary department.
<!-- DOCX_P0025 -->
#### User Management
<!-- DOCX_P0026 -->
Synchronize and manage users from local and/or Azure/Local MS Active Directory (daily) to reflect new changes.
<!-- DOCX_P0027 -->
Deleted users from MS Active Directory are put in Trash Bin automatically. Trigger call-back to soft delete users in related applications.
<!-- DOCX_P0028 -->
Users in EAP Trash Bin are not relevant to applications anymore but still synchronized with MS AD to update new properties if there are any.
<!-- DOCX_P0029 -->
Create and manage external users which do not belong to the organization (application specific users).
<!-- DOCX_P0030 -->
Centralized authentication, Single Sign-On (SSO) across all systems
<!-- DOCX_P0031 -->
Synchronized users to authorized registered applications.
<!-- DOCX_P0032 -->
Users’ information is regularly sent to registered applications via automatic synchronization (daily) and admin manual push.
<!-- DOCX_P0033 -->
Allow admin to clone Role and Authorized Access from a user to another user. This cloning feature will also trigger related applications to clone role and permission of the user. The cloned user will have exact Role and Authorized Access as the original user.
<!-- DOCX_P0034 -->
Allow admin to replace a user by another user. The new user will have all roles/permissions and replace position in Organization chart of the replaced user. The new user will have exact Role and Authorized Access as the replaced user. The replaced user will be disabled. This also trigger replacement in related applications.
<!-- DOCX_P0035 -->
Restore deleted user in EAP will trigger call-back to restore deleted user in related applications.
<!-- DOCX_P0036 -->
All actions in this section must be logged with information of actor and time of action.
<!-- DOCX_P0037 -->
#### User Group Management
<!-- DOCX_P0038 -->
Allow to create User Group of similar users.
<!-- DOCX_P0039 -->
Allow to manage User Groups and their members
<!-- DOCX_P0040 -->
Allow to authorize access to certain registered applications to user groups.
<!-- DOCX_P0041 -->
Assigning user to a group will automatically authorize all access of the group to that user.
<!-- DOCX_P0042 -->
Remove a user from a group will revoke all authorized access of the group from that user.
<!-- DOCX_P0043 -->
#### Delegation Management
<!-- DOCX_P0044 -->
Users (mainly managers) can choose other users to act on their behalf in other registered applications during their absence period.
<!-- DOCX_P0045 -->
A delegation application can define multiple delegation days (and half day), each day must define 1 delegated user.
<!-- DOCX_P0046 -->
Related applications must be notified / called to process appropriate actions (each registered app may prepare for delegation differently).
<!-- DOCX_P0047 -->
User can decide to send Delegation Notification Email to all users or a specific user in the organization.
<!-- DOCX_P0048 -->
Delegation Information is provided within user authentication process, however, access to certain function is decided by registered applications by their own policies.
<!-- DOCX_P0049 -->
E.g.: Administration Manager can delegate his role to one of his staff in central Application Platform. After delegated user login, other registered applications knows that the logged in user can act on behalf of Administration Manager. Human Resource Management application (HRM) would allow delegated user to approve Leave and OT applications but does not allow delegated user to access salary and allowance information because these permissions are defined in application’s rules/policies.
<!-- DOCX_P0050 -->
In case User A delegate to user B, any action of user B will be log as user B on behalf of user A.
<!-- DOCX_P0052 -->
### Application Management
<!-- DOCX_P0053 -->
Allow to register new applications to the platform with some basic but not limited information as:
<!-- DOCX_P0054 -->
Application name
<!-- DOCX_P0055 -->
Icon with multiple size (Medium, Small)
<!-- DOCX_P0056 -->
OU and Assigned Users synchronization call-back
<!-- DOCX_P0057 -->
User Deleting and Restoring call-back (option to keep previous role/permission)
<!-- DOCX_P0058 -->
User role clone and user replacement call-back
<!-- DOCX_P0059 -->
API entry point
<!-- DOCX_P0060 -->
Provide registered Applications with API entry point for user authentication, user delegation.
<!-- DOCX_P0061 -->
Registered Applications are listed in Application Platform portal.
<!-- DOCX_P0062 -->
Stand-alone applications which cannot be registered to this application platform may also be added to centrally provide access link: e.g.: IT’s device consoles or 3rd party applications.
<!-- DOCX_P0063 -->
### Access Control
<!-- DOCX_P0064 -->
Each registered application will have its own access control policies. However, since user authentication and identification are done centrally, the application platform must be able to authorize user and user groups access to certain registered applications.
<!-- DOCX_P0065 -->
Delegation is also done centrally in application platform. All other applications can retrieve delegation information via user log-in and session renew process.
<!-- DOCX_P0066 -->
Login session must be re-checked regularly and cannot exceed user and delegation validity period.
<!-- DOCX_P0067 -->
Application access can be assigned per User / User Group and per Application basis. This can be done as mass assignment (multiple users per application or multiple applications per user/user group at once).
<!-- DOCX_P0068 -->
### Email Notification
<!-- DOCX_P0069 -->
Admin can create set of email templates for certain applications
<!-- DOCX_P0070 -->
Has API to allow other applications to modify assigned email notifications
<!-- DOCX_P0071 -->
Has API to queue emails from registered applications with certain assigned templates
<!-- DOCX_P0072 -->
### In App Notification (optional)
<!-- DOCX_P0073 -->
Has API to send notification from originating application to central EAP to alert user.
<!-- DOCX_P0074 -->
The notification contain at least message, access link ….
<!-- DOCX_P0075 -->
### File management (optional)
<!-- DOCX_P0076 -->
Centrally manage upload and download file via API between registered applications and EAP
<!-- DOCX_P0077 -->
Support application server file system as well as other services: Google Drive, OneDrive, NAS, NetApp file server …
<!-- DOCX_P0079 -->
## Human Resources Management (HRM)
<!-- DOCX_P0081 -->
### Staff Management Module
<!-- DOCX_P0083 -->
# Employee Lifecycle
<!-- DOCX_P0084 -->
Recruitment -> Pre-employment -> Onboarding -> Employment -> Transfer / Promotion -> Salary Revision -> Performance Review -> Training -> Contract Renewal -> Termination -> Termination -> Archive
<!-- DOCX_P0085 -->
# Common Requirements
<!-- DOCX_P0086 -->
Applicable for every Staff Management screen.
<!-- DOCX_P0087 -->
General Functions
<!-- DOCX_P0088 -->
Create
<!-- DOCX_P0089 -->
Edit
<!-- DOCX_P0090 -->
View
<!-- DOCX_P0091 -->
Delete (HR Administrator only)
<!-- DOCX_P0092 -->
Clone
<!-- DOCX_P0093 -->
Archive
<!-- DOCX_P0094 -->
Print
<!-- DOCX_P0095 -->
Export Excel
<!-- DOCX_P0096 -->
Export PDF
<!-- DOCX_P0097 -->
Upload Attachment
<!-- DOCX_P0098 -->
Download Attachment
<!-- DOCX_P0099 -->
Search: Search by
<!-- DOCX_P0100 -->
Employee ID
<!-- DOCX_P0101 -->
Employee Name
<!-- DOCX_P0102 -->
Company
<!-- DOCX_P0103 -->
Department
<!-- DOCX_P0105 -->
Position
<!-- DOCX_P0106 -->
Grade (Assistant/Secretary, Officer/Engineer, Snr Officer/Engineer, Supervisor/Team Leader/Advisor, Line Manager, GM/DGM)
<!-- DOCX_P0107 -->
Employment Status (active, inactive, resigned, withdrawal from partners…)
<!-- DOCX_P0108 -->
Employee Type: Expat Secondee, PVEP Secondee, National Direct Hire
<!-- DOCX_P0109 -->
Nationality
<!-- DOCX_P0110 -->
Contract Type
<!-- DOCX_P0111 -->
Joining date/year
<!-- DOCX_P0113 -->
#### Recruitment
<!-- DOCX_P0114 -->
##### Employee requisition
<!-- DOCX_P0115 -->
Workflow:
<!-- DOCX_P0116 -->
Line Manager initiate Employee Requisition (ER) form, compose JD in form -> submit to HR Manager, CC HR
<!-- DOCX_P0117 -->
HR prepare ER IOM -> submit to DGM -> GM
<!-- DOCX_P0118 -->
If approved IOM, HR publish Job Ad with JD on HLHV website (if there is any), email all staff.
<!-- DOCX_P0120 -->
General Requirement
<!-- DOCX_P0121 -->
Each recruitment is for a certain Position.
<!-- DOCX_P0122 -->
Internet user is only allowed to submit info form and attach CV to certain Recruitment in valid for time period.
<!-- DOCX_P0123 -->
HR can manage list of Position.
<!-- DOCX_P0124 -->
##### CV Collecting
<!-- DOCX_P0125 -->
Record candidate info of each Recruitment.
<!-- DOCX_P0126 -->
Name
<!-- DOCX_P0127 -->
Work Experience
<!-- DOCX_P0128 -->
Background
<!-- DOCX_P0129 -->
Email
<!-- DOCX_P0130 -->
….
<!-- DOCX_P0132 -->
#### Labor Contract Management
<!-- DOCX_P0133 -->
Basic contract info:
<!-- DOCX_P0134 -->
Staff personal info
<!-- DOCX_P0135 -->
Employee type
<!-- DOCX_P0136 -->
Contract type
<!-- DOCX_P0137 -->
…..(refer iHRP)
<!-- DOCX_P0138 -->
Status: active, expired, in-active.
<!-- DOCX_P0139 -->
Auto Remind contract 3 months in advance: (Auto Reminder
<!-- DOCX_P0140 -->
90 days, 60 days, 30 days, 7 days)
<!-- DOCX_P0141 -->
Each staff may have multiple contracts
<!-- DOCX_P0142 -->
Be able to upload signed contracts, after uploading final signed contract, lock the contract.
<!-- DOCX_P0143 -->
Clone a contract to a new draft one.
<!-- DOCX_P0144 -->
Report:
<!-- DOCX_P0145 -->
List all contract each staff.
<!-- DOCX_P0146 -->
List all current contracts of all current staffs, filter by employee types.
<!-- DOCX_P0147 -->
List all contracts: filter by employee types, time period, contract types, …<contract form fields>
<!-- DOCX_P0148 -->
#### Dependent Management:
<!-- DOCX_P0149 -->
Information Management
<!-- DOCX_P0150 -->
Relationship: Parent, brother & sister, Wife/ husband, child
<!-- DOCX_P0151 -->
Last name, First name
<!-- DOCX_P0152 -->
Gender
<!-- DOCX_P0153 -->
YOB
<!-- DOCX_P0154 -->
Status: Dead/Alive
<!-- DOCX_P0155 -->
Blood type
<!-- DOCX_P0156 -->
ID No, Issue date, Issue Place
<!-- DOCX_P0157 -->
ID Passport, Issue date, Effective date, Expired date
<!-- DOCX_P0158 -->
Address
<!-- DOCX_P0159 -->
Contact
<!-- DOCX_P0160 -->
Telephone
<!-- DOCX_P0161 -->
Occupation
<!-- DOCX_P0162 -->
Work place
<!-- DOCX_P0163 -->
Note
<!-- DOCX_P0164 -->
Others
<!-- DOCX_P0165 -->
Eligible for Insurance
<!-- DOCX_P0166 -->
Tax Dependent Deduction
<!-- DOCX_P0167 -->
Emergency Contact
<!-- DOCX_P0168 -->
Dependent Status
<!-- DOCX_P0169 -->
Supporting Document
<!-- DOCX_P0170 -->
Birth Certificate
<!-- DOCX_P0171 -->
Citizen ID
<!-- DOCX_P0172 -->
Passport
<!-- DOCX_P0173 -->
Medical Insurance
<!-- DOCX_P0175 -->
#### Work Experience:
<!-- DOCX_P0176 -->
Describe requirement
<!-- DOCX_P0177 -->
Monitor, manage the process of transfer, promotion of employee
<!-- DOCX_P0178 -->
Employee’s process was changed rows on data grid.
<!-- DOCX_P0179 -->
User can edit data of a row on grid by clicking on it. Data will be filled back the text box to user can edit and save as needed.
<!-- DOCX_P0180 -->
Screen:
<!-- DOCX_P0181 -->
![Embedded DOCX image image1.png](assets-v1/image1.png)
<!-- DOCX_P0182 -->
Information Management:
<!-- DOCX_P0183 -->
Effective date: require input
<!-- DOCX_P0184 -->
End date
<!-- DOCX_P0185 -->
Status change
<!-- DOCX_P0186 -->
Is decision?: The system manage decision info if get decision which transfer or promote job
<!-- DOCX_P0187 -->
Decision number
<!-- DOCX_P0188 -->
Signing date
<!-- DOCX_P0189 -->
Signee
<!-- DOCX_P0190 -->
Post title of signee
<!-- DOCX_P0191 -->
Attached file
<!-- DOCX_P0192 -->
Note
<!-- DOCX_P0193 -->
Organization information’s, department transfer
<!-- DOCX_P0194 -->
From Corp, to Corp
<!-- DOCX_P0195 -->
From Location, to location
<!-- DOCX_P0196 -->
From Company, to Company
<!-- DOCX_P0197 -->
From department, to department
<!-- DOCX_P0198 -->
From Group, to Group
<!-- DOCX_P0199 -->
From Post Category, to Post Category
<!-- DOCX_P0200 -->
From Post Title, to Post Title: System will load Post Category when user choose Job level
<!-- DOCX_P0201 -->
From Leave Level, to Leave Level
<!-- DOCX_P0202 -->
Job Code
<!-- DOCX_P0203 -->
Nature of employment
<!-- DOCX_P0205 -->
#### Personal Info:
<!-- DOCX_P0206 -->
General Information
<!-- DOCX_P0207 -->
Employee ID (Auto-generated)
<!-- DOCX_P0208 -->
Payroll ID
<!-- DOCX_P0209 -->
Full Name (English & Vietnamese)
<!-- DOCX_P0210 -->
Gender
<!-- DOCX_P0211 -->
Date of Birth
<!-- DOCX_P0212 -->
Place of Birth
<!-- DOCX_P0213 -->
Nationality
<!-- DOCX_P0214 -->
Ethnicity (optional)
<!-- DOCX_P0215 -->
Marital Status
<!-- DOCX_P0216 -->
Religion (optional)
<!-- DOCX_P0217 -->
Photo
<!-- DOCX_P0218 -->
Identification
<!-- DOCX_P0219 -->
Citizen ID
<!-- DOCX_P0220 -->
Passport
<!-- DOCX_P0221 -->
Tax Code
<!-- DOCX_P0222 -->
Social Insurance Number
<!-- DOCX_P0223 -->
Health Insurance Number
<!-- DOCX_P0224 -->
Work Permit (for Expat)
<!-- DOCX_P0225 -->
Visa
<!-- DOCX_P0226 -->
Contact
<!-- DOCX_P0227 -->
Permanent Address
<!-- DOCX_P0228 -->
Temporary Address
<!-- DOCX_P0229 -->
Mailing Address
<!-- DOCX_P0230 -->
Mobile
<!-- DOCX_P0231 -->
Home Phone
<!-- DOCX_P0232 -->
Personal Email
<!-- DOCX_P0233 -->
Company Email
<!-- DOCX_P0234 -->
Emergency Contact
<!-- DOCX_P0235 -->
Emergency Relationship
<!-- DOCX_P0236 -->
Emergency Phone
<!-- DOCX_P0237 -->
Medical
<!-- DOCX_P0238 -->
Blood Group
<!-- DOCX_P0239 -->
Allergy
<!-- DOCX_P0240 -->
Chronic Disease
<!-- DOCX_P0241 -->
Disability
<!-- DOCX_P0242 -->
Health Check Result
<!-- DOCX_P0243 -->
Last Medical Check Date
<!-- DOCX_P0245 -->
#### Employment Info:
<!-- DOCX_P0246 -->
Company
<!-- DOCX_P0247 -->
Department
<!-- DOCX_P0248 -->
Team/Group
<!-- DOCX_P0249 -->
Position
<!-- DOCX_P0250 -->
Job Grade
<!-- DOCX_P0251 -->
Employment Type
<!-- DOCX_P0252 -->
Employee Category
<!-- DOCX_P0253 -->
Nature of Employment
<!-- DOCX_P0254 -->
Reporting Line
<!-- DOCX_P0255 -->
Effective Date
<!-- DOCX_P0256 -->
Probation
<!-- DOCX_P0257 -->
Confirmation Date
<!-- DOCX_P0258 -->
Official Start Date
<!-- DOCX_P0259 -->
Retirement Date
<!-- DOCX_P0260 -->
## Employment Status
<!-- DOCX_P0263 -->
Mỗi thay đổi sẽ lưu:
<!-- DOCX_P0264 -->
Promotion
<!-- DOCX_P0265 -->
Transfer
<!-- DOCX_P0266 -->
Rotation
<!-- DOCX_P0267 -->
Secondment
<!-- DOCX_P0268 -->
Acting Position
<!-- DOCX_P0270 -->
#### Qualification Management:
<!-- DOCX_P0271 -->
Education
<!-- DOCX_P0272 -->
Certification
<!-- DOCX_P0273 -->
Professional License
<!-- DOCX_P0274 -->
Training Certificate
<!-- DOCX_P0275 -->
Language
<!-- DOCX_P0276 -->
Computer Skill
<!-- DOCX_P0277 -->
Professional Membership
<!-- DOCX_P0279 -->
#### Salary History:
<!-- DOCX_P0280 -->
Salary.
<!-- DOCX_P0281 -->
Salary Revision
<!-- DOCX_P0282 -->
Promotion Salary
<!-- DOCX_P0283 -->
Merit Increase
<!-- DOCX_P0284 -->
Market Adjustment
<!-- DOCX_P0285 -->
Annual Review
<!-- DOCX_P0286 -->
Allowance Revision
<!-- DOCX_P0287 -->
Bonus History
<!-- DOCX_P0288 -->
Currency History
<!-- DOCX_P0289 -->
Exchange Rate
<!-- DOCX_P0290 -->
Approval Workflow
<!-- DOCX_P0291 -->
Salary Letter
<!-- DOCX_P0292 -->
Salary Change Reason
<!-- DOCX_P0294 -->
#### Allowance History
<!-- DOCX_P0295 -->
#### Career Development
<!-- DOCX_P0296 -->
#### Performance Appraisal:
<!-- DOCX_P0297 -->
## Form
<!-- DOCX_P0298 -->
Annual KPI
<!-- DOCX_P0299 -->
Mid-year Review
<!-- DOCX_P0300 -->
Year-end Review
<!-- DOCX_P0301 -->
Competency Evaluation
<!-- DOCX_P0302 -->
Behavior Assessment
<!-- DOCX_P0303 -->
360 Feedback
<!-- DOCX_P0304 -->
Overall Rating
<!-- DOCX_P0305 -->
Performance History
<!-- DOCX_P0306 -->
Performance Improvement Plan
<!-- DOCX_P0307 -->
Promotion Recommendation
<!-- DOCX_P0308 -->
#### Business Ethic:
<!-- DOCX_P0309 -->
Form
<!-- DOCX_P0310 -->
Statistics:
<!-- DOCX_P0311 -->
Violation History
<!-- DOCX_P0312 -->
Investigation
<!-- DOCX_P0313 -->
Disciplinary Action
<!-- DOCX_P0314 -->
### Recruitment
<!-- DOCX_P0315 -->
#### Employee requisition
<!-- DOCX_P0316 -->
Workflow:
<!-- DOCX_P0317 -->
Line Manager initiate Employee Requisition (ER) form, compose JD in form -> submit to HR Manager, CC HR
<!-- DOCX_P0318 -->
HR prepare ER IOM -> submit to DGM -> GM
<!-- DOCX_P0319 -->
If approved IOM, HR publish Job Ad with JD on HLHV website (if there is any), email all staff.
<!-- DOCX_P0321 -->
General Requirement
<!-- DOCX_P0322 -->
Each recruitment is for a certain Position.
<!-- DOCX_P0323 -->
Internet user is only allowed to submit info form and attach CV to certain Recruitment in valid for time period.
<!-- DOCX_P0324 -->
HR can manage list of Position.
<!-- DOCX_P0325 -->
#### CV Collecting
<!-- DOCX_P0326 -->
Record candidate info of each Recruitment.
<!-- DOCX_P0327 -->
Name
<!-- DOCX_P0328 -->
Work Experience (position, working period, previous companies & operating field of the previous companies)
<!-- DOCX_P0329 -->
Background
<!-- DOCX_P0330 -->
Email
<!-- DOCX_P0331 -->
….
<!-- DOCX_P0333 -->
#### Candidate Management:
<!-- DOCX_P0334 -->
##### Store
<!-- DOCX_P0335 -->
Personal information
<!-- DOCX_P0336 -->
Contact information
<!-- DOCX_P0337 -->
Education
<!-- DOCX_P0338 -->
Working experience
<!-- DOCX_P0339 -->
CV
<!-- DOCX_P0340 -->
Certificates
<!-- DOCX_P0341 -->
Expected salary
<!-- DOCX_P0342 -->
Current salary
<!-- DOCX_P0343 -->
Notice period
<!-- DOCX_P0344 -->
Recruitment source
<!-- DOCX_P0345 -->
Interview history
<!-- DOCX_P0346 -->
Assessment results
<!-- DOCX_P0347 -->
##### Allow
<!-- DOCX_P0348 -->
Upload CV
<!-- DOCX_P0349 -->
Multiple attachments
<!-- DOCX_P0350 -->
Candidate tags
<!-- DOCX_P0351 -->
Candidate status
<!-- DOCX_P0352 -->
#### Recruitment Approval workflow:
<!-- DOCX_P0353 -->
Interview report & recommendation: HR & Interviewers-> Line Manager -> Management
<!-- DOCX_P0354 -->
Generate: Offer Letter, salary proposal => Track: candidate accepted, Rejected, expired, withdrawn
<!-- DOCX_P0355 -->
Accepted: Pre-employment health check
<!-- DOCX_P0356 -->
#### Pre-Employment Checklist
<!-- DOCX_P0357 -->
HR generates forms & sends to related to responsible PICs
<!-- DOCX_P0358 -->
## Info:
<!-- DOCX_P0359 -->
Staff name
<!-- DOCX_P0360 -->
Position
<!-- DOCX_P0361 -->
Department
<!-- DOCX_P0362 -->
Starting date
<!-- DOCX_P0363 -->
Staff Contact: Email, Telephone
<!-- DOCX_P0364 -->
Required documents/info: photo, ID, tax code, Social Insurance code, emergency contact, dependents for PIT deduction….
<!-- DOCX_P0367 -->
### Generic To Line Manager Approval Workflows:
<!-- DOCX_P0368 -->
#### For normal staff forms:
<!-- DOCX_P0369 -->
![Embedded DOCX image image2.png](assets-v1/image2.png)
<!-- DOCX_P0370 -->
#### For Group Leader (supervisor)forms:
<!-- DOCX_P0371 -->
![Embedded DOCX image image3.png](assets-v1/image3.png)
<!-- DOCX_P0372 -->
#### For Deputy Line Manager (DLM) forms:
<!-- DOCX_P0373 -->
![Embedded DOCX image image4.png](assets-v1/image4.png)
<!-- DOCX_P0374 -->
#### For Line Manager (LM) forms:
<!-- DOCX_P0375 -->
![Embedded DOCX image image5.png](assets-v1/image5.png)
<!-- DOCX_P0376 -->
#### For Deputy General Manager (DGM) forms:
<!-- DOCX_P0377 -->
![Embedded DOCX image image6.png](assets-v1/image6.png)
<!-- DOCX_P0378 -->
#### For General Manager (GM) forms:
<!-- DOCX_P0379 -->
![Embedded DOCX image image7.png](assets-v1/image7.png)
<!-- DOCX_P0380 -->
### Generic Full Level Approval Workflows
<!-- DOCX_P0381 -->
The actual starting point of approval workflow is depended on the level of originator.
<!-- DOCX_P0382 -->
![Embedded DOCX image image8.png](assets-v1/image8.png)
<!-- DOCX_P0384 -->
![Embedded DOCX image image7.png](assets-v1/image7.png)
<!-- DOCX_P0385 -->
### Timesheet
<!-- DOCX_P0386 -->
#### Leave Management
<!-- DOCX_P0387 -->
##### Approval workflow
<!-- DOCX_P0388 -->
Please see section Generic To Line Manager Approval Workflow above.
<!-- DOCX_P0389 -->
##### General requirements:
<!-- DOCX_P0390 -->
Smallest unit for a Leave application is 4 hours (either morning or afternoon). Default 8 hours (full day) is added.
<!-- DOCX_P0391 -->
It is required to choose a leave period within each leave day if not full day: either morning or afternoon or full day (default).
<!-- DOCX_P0392 -->
Single Leave application can be mixed of multiple leave days; and are approved (or rejected) all at once.
<!-- DOCX_P0393 -->
E.g.:
<!-- DOCX_P0394 -->
17th Oct full day.
<!-- DOCX_P0395 -->
18th Oct morning only.
<!-- DOCX_P0396 -->
20th Oct afternoon only.
<!-- DOCX_P0397 -->
Single Leave application can only be 1 type of leave (annual leave, sick leave, unpaid leave ….).
<!-- DOCX_P0398 -->
Every event of Leave application (submit, approve, reject, recall …), notification will be sent to relevant parties.
<!-- DOCX_P0399 -->
After submitting Leave Application, staff can recall the Leave Application any time, unless it is approved at highest level of workflow.
<!-- DOCX_P0400 -->
Leave days and hours are only recorded into monthly timesheet after Leave Application is approved at highest level of its approval workflow.
<!-- DOCX_P0401 -->
Staff can submit a Leave Cancellation form to cancel morning/afternoon/whole day of all or some leave days of approved Leave Applications.
<!-- DOCX_P0402 -->
Staff can revise rejected/cancelled leave applications and re-submit later. The system will clone the revised application to a new draft application; and link the revised application as previous version for reference.
<!-- DOCX_P0403 -->
Approved leave date and hours are automatically added to month timesheet of the staff.
<!-- DOCX_P0404 -->
In creating leave application form, when staff pick a leave type, leave balance of that type (if there is any) should be displayed.
<!-- DOCX_P0405 -->
Information Management:
<!-- DOCX_P0406 -->
Filter data to list Leave application/Leave cancellation/Leave approved/Leave Type/ Leave period/Status of Leave (Approved, Disapproved, Submitted, rejected, saved…)
<!-- DOCX_P0407 -->
View details leave application.
<!-- DOCX_P0410 -->
##### Leave types:
<!-- DOCX_P0411 -->
Annual leave: each user has a leave entitlement based on their nature of employment type (Expat: 28 days of home leave, NS & NDH: 15 days), seniority work for company/year of social insurance contributions: 5 years get 1 additional leave day
<!-- DOCX_P0412 -->
Compensation Leave: <when and how to calculate entitlement of this???>
<!-- DOCX_P0413 -->
When: staff’s working by requested out of normal working time.
<!-- DOCX_P0414 -->
Onshore staff working offshore: 3 days working offshore = 1 compensation day; 1 day weekend & public holiday = 1 compensation day. The compensation should be taken within 2 weeks after offshore trip.
<!-- DOCX_P0415 -->
Compassionate Leave: wedding/funeral of staff/staff's parent/parent-in-law/spouse and child. (for PVEP secondee and National Direct Hire staff -> Follow Labor Code
<!-- DOCX_P0416 -->
Unpaid Leave: Link to timesheet & payroll.
<!-- DOCX_P0417 -->
Leave paid by Social Insurance Fund: Applicable to Employees in accordance with Social Insurance Law of Viet Nam.
<!-- DOCX_P0418 -->
Sick Leave<3 days: only applicable for PVEP Secondee and National DH staff. Maximum 10 days/year accumulated.
<!-- DOCX_P0419 -->
Sick leave >3 days: paid by Social Insurance, not by JOCs
<!-- DOCX_P0420 -->
Offshore leave:
<!-- DOCX_P0421 -->
for offshore staff: 3 weeks on, 3 weeks off (HR can adjust for example: 4 weeks on, 4 weeks off)
<!-- DOCX_P0422 -->
For Office/onshore Staff (this is also called compensation leave) 3 days offshore working will got 1 day offshore leave, if working in Weekends & public holidays, each working day = 1 day compensation
<!-- DOCX_P0423 -->
##### Leave Entitlement
<!-- DOCX_P0424 -->
Each staff has a leave entitlement record for each year. This defines maximum number of leave days of each type for a certain year.
<!-- DOCX_P0425 -->
Annual Leave and Compensation Leave that left over from previous year subject for approval to carried to following year.
<!-- DOCX_P0426 -->
National Direct Hire/expat: Max 10 days of annual leave carry-over to the 1st quarter of the following year. After 1st quarter of the following year, if leave carry-over is not used up, the balance will be forfeited.
<!-- DOCX_P0427 -->
NS: all their leave balance of the previous year to the 1st quarter of the following year. After 1st quarter of the following year, if leave carry-over is not used up, the balance will be forfeited.
<!-- DOCX_P0428 -->
Be able to manage Annual Leave entitlement history. Nên có tính năng tự động tăng ngày phép vì như vậy sẽ dễ cho người sử dụng & quản lý)
<!-- DOCX_P0429 -->
##### Leave Setting
<!-- DOCX_P0430 -->
HR có thể thêm Leave Type
<!-- DOCX_P0431 -->
HR có thể điều chỉnh leave policy như thay đổi số ngày leave entitlement khi policy thay đổi
<!-- DOCX_P0432 -->
HR can cut off their unused leave days.
<!-- DOCX_P0433 -->
##### Email notification
<!-- DOCX_TABLE_001 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve - escalate to next approver | Next approver | Originator, approver have just action |
| Reject | Originator | All approvers has been involved |
| Final Approve | Originator | Originator, approver have just action |
| Recall | Originator | All approvers has been involved |
| Cancel | Originator | All approvers has been involved |
<!-- DOCX_P0434 -->
##### Reports
<!-- DOCX_P0435 -->
Staff can see list of Leave Applications of him/her in each year.
<!-- DOCX_P0436 -->
Leave History: Line Managers and HR can see list of leave entitlements, taken, balance of each leave type of each staff. The report also includes a table of leave type and duration for each day of every month in certain year.
<!-- DOCX_P0437 -->
Departmental Leave: all staff can see a leave day and type of all staff in the same department for every day in a certain month.
<!-- DOCX_P0438 -->
Export form to PDF
<!-- DOCX_P0439 -->
#### Overtime (OT) Management.
<!-- DOCX_P0440 -->
##### Approval workflow
<!-- DOCX_P0441 -->
The Overtime application uses Generic Full Level Approval Workflow section above.
<!-- DOCX_P0442 -->
Nếu muốn chỉ cần tới LM approve thì cần điều chỉnh policy và authorization (Theo policy thì OT phải được Management duyệt)
<!-- DOCX_P0443 -->
##### General requirement:
<!-- DOCX_P0444 -->
Overtime (OT) is a working period which is beyond normal working hours.
<!-- DOCX_P0445 -->
OT count for each day will be automatically added to monthly timesheet.
<!-- DOCX_P0446 -->
OT must be recorded into each company (Hoang Long or Hoan Vu)
<!-- DOCX_P0447 -->
Minimum unit for OT is 1 hour.
<!-- DOCX_P0448 -->
Day shift of a day is from 06:00 to 22:00 of that day.
<!-- DOCX_P0449 -->
Night shift of a day is from 22:00 of that day to 06:00 am next day and is counted for that day instead of the next day.
<!-- DOCX_P0450 -->
Pay rate for OT hour are:
<!-- DOCX_P0451 -->
Day shift workday: 1.5 * normal hourly rate
<!-- DOCX_P0452 -->
Day shift Weekend: 2.0 * normal hourly rate
<!-- DOCX_P0453 -->
Day shift Public Holiday: 3.0 * normal hourly rate
<!-- DOCX_P0454 -->
Night shift workday without day shift OT: 2.0 * normal hourly rate ???
<!-- DOCX_P0455 -->
Night shift workday following day shift OT: 2.1 * normal hourly rate
<!-- DOCX_P0456 -->
Night shift Weekend: 2.7 * normal hourly rate
<!-- DOCX_P0457 -->
Night shift Public Holiday: 3.9 * normal hourly rate
<!-- DOCX_P0458 -->
Each On-shore staff can have maximum of 40 hours OT each month, and 200 hours each year.
<!-- DOCX_P0459 -->
Each Off-shore staff can have maximum of 40 hours OT each month, and maximum of 300 hours each year.
<!-- DOCX_P0460 -->
Maximum OT hour for each day:
<!-- DOCX_P0461 -->
Working OT on-shore: max 4 hours for each normal days, max 12 hours for each day-off or public holiday.
<!-- DOCX_P0462 -->
Working OT off-shore: max 2 hours for each day.
<!-- DOCX_P0463 -->
After complete the OT job, staff need to submit actual hour for verification up to Line Manager.
<!-- DOCX_P0464 -->
Extra allowance for offshore staff:
<!-- DOCX_P0465 -->
Offshore staff going to training or business trip during the time-off days will get allowance =100% base salary.
<!-- DOCX_P0466 -->
Offshore staff working onshore during their time-off, they will be compensated at 150% of base hour rate for each hour worked onshore, not exceeding 8hrs/day
<!-- DOCX_P0467 -->
If offshore staff working beyond their standard shift days (3 weeks/4 weeks), they are entitled OT as per Labor Code
<!-- DOCX_P0468 -->
Onshore staff working offshore
<!-- DOCX_P0469 -->
If working on weekend days, compensation = 200% base day rate for each day work offshore
<!-- DOCX_P0470 -->
If working on public & company holidays, compensation = 300% base day rate for each day work offshore
<!-- DOCX_P0471 -->
##### Email notification
<!-- DOCX_TABLE_002 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve - escalate to next approver | Next approver | Originator, approver have just action |
| Reject | Originator | All approvers has been involved |
| Final Approve | Originator | Originator, approver have just action |
| Recall | Originator | All approvers has been involved |
| Cancel | Originator | All approvers has been involved |
<!-- DOCX_P0472 -->
##### OT Reports
<!-- DOCX_P0473 -->
Each staff/HR can see list of OT applications in each year
<!-- DOCX_P0474 -->
Accumulated OT report: Managers/HR can see accumulated OT report of each month and total of the year for all staff.
<!-- DOCX_P0475 -->
Monthly OT report: Managers/HR can see which day, shift, number of OT hours and description within certain month of certain staff.
<!-- DOCX_P0476 -->
Export form to PDF
<!-- DOCX_P0477 -->
Be able to filter OT report by Month/from Month to Month/employee type/company/department
<!-- DOCX_P0479 -->
##### OT Setting
<!-- DOCX_P0480 -->
Set the limit of max OT working: max 200hrs/year, 4 hrs/ normal working day, 12hrs/weekend or Public holidays
<!-- DOCX_P0481 -->
Apply before working OT
<!-- DOCX_P0482 -->
HR can review & reject if any
<!-- DOCX_P0483 -->
#### Travel Request Management
<!-- DOCX_P0484 -->
##### Approval workflow:
<!-- DOCX_P0485 -->
The Travel Request uses a Generic Full Level Approval Workflow above.
<!-- DOCX_P0486 -->
##### General Requirements:
<!-- DOCX_P0487 -->
Approved Travel Request days will automatically be added into monthly Timesheet.
<!-- DOCX_P0488 -->
Must distinguish travel purpose for: HL, HV, HLHV.
<!-- DOCX_P0489 -->
Onshore staff apply for business trip for working offshore, those day will recorded as Offshore working rather than business travel and enjoy offshore allowance rather than business allowance.
<!-- DOCX_P0490 -->
Phân biệt đc ngày onshore và offshore (ví dụ: Travel request của onshore staff để đi offshore, ngày đầu trước khi demobilization thì hưởng business allowance, những ngày sau tính offshore allowance…)
<!-- DOCX_P0491 -->
Travel days during weekend and public holidays are not counted as working or business travel hour on timesheet. However, staff still receive travel allowances for those days.
<!-- DOCX_P0492 -->
No OT are counted during business travel trip.
<!-- DOCX_P0493 -->
Travel Request must record travel continuous dates.
<!-- DOCX_P0494 -->
Travel dates include day-off (weekend/alternative leave day) and public holidays.
<!-- DOCX_P0495 -->
Other information:
<!-- DOCX_P0496 -->
Passport required?
<!-- DOCX_P0497 -->
Visa required ?
<!-- DOCX_P0498 -->
Air ticket required?
<!-- DOCX_P0499 -->
Car / Hydrofoil required?
<!-- DOCX_P0500 -->
Accommodation required ? How many days?
<!-- DOCX_P0501 -->
Allowance days?
<!-- DOCX_P0502 -->
Travel Request cancellation will cancel the whole business trip. Staff need to raise another Travel Request instead of editing approved one.
<!-- DOCX_P0503 -->
##### Email notification
<!-- DOCX_TABLE_003 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve - escalate to next approver | Next approver | Originator, approver have just action |
| Reject | Originator | All approvers has been involved |
| Final Approve | Originator | Originator, approver have just action |
| Recall | Originator | All approvers has been involved |
| Cancel | Originator | All approvers has been involved |
<!-- DOCX_P0504 -->
##### Reports
<!-- DOCX_P0505 -->
Each staff can see list of self’s Travel Request applications in each years
<!-- DOCX_P0506 -->
Export form to PDF/email
<!-- DOCX_P0507 -->
Filter by staff/dept/year/company
<!-- DOCX_P0508 -->
#### Group Travel Request Management
<!-- DOCX_P0509 -->
##### Approval workflow:
<!-- DOCX_P0510 -->
The Travel Request uses a Generic Full Level Approval Workflow above for each of the travelling staff.
<!-- DOCX_P0511 -->
Each supervisor and manager only needs to approve once for all staff that are under his/her management.
<!-- DOCX_P0512 -->
If any supervisor and manager reject the Group Travel Request, the whole request is rejected and comes back to originator.
<!-- DOCX_P0514 -->
##### General Requirements:
<!-- DOCX_P0515 -->
Approved Group Travel Request days will automatically be added into monthly Timesheet of each participant.
<!-- DOCX_P0516 -->
Must distinguish travel purpose for: HL, HV, HLHV.
<!-- DOCX_P0517 -->
Group Travel Request must record travel continuous dates.
<!-- DOCX_P0518 -->
Travel dates include day-off but does not count 8 hours on timesheet. Staff still have travel allowance for those day-off days.
<!-- DOCX_P0519 -->
Other information:
<!-- DOCX_P0520 -->
Passport required?
<!-- DOCX_P0521 -->
Visa required ?
<!-- DOCX_P0522 -->
Air ticket required?
<!-- DOCX_P0523 -->
Car / Hydrofoil required?
<!-- DOCX_P0524 -->
Accommodation required ? How many days?
<!-- DOCX_P0525 -->
Allowance days?
<!-- DOCX_P0526 -->
Travel Request cancellation will cancel the whole business trip. Originator need to raise another Travel Request instead of editing approved one.
<!-- DOCX_P0527 -->
##### Email notification
<!-- DOCX_TABLE_004 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | All Next approver | Originator, all participant staff. |
| Approve - escalate to next approver | Next approver | Originator, approver have just action, all participant staffs under the approver. |
| Reject | Originator | Originator, all participant staff, All approvers has been involved |
| Final Approve | Originator | Originator, all participant staff, All approvers have been involved |
| Recall | Originator | All approvers have been involved |
| Cancel | Originator | All approvers have been involved |
<!-- DOCX_P0528 -->
##### Reports
<!-- DOCX_P0529 -->
Each staff can see list of self’s Group Travel Request applications in each years
<!-- DOCX_P0530 -->
Each staff can see list of self’s originated Group Travel Request applications in each year
<!-- DOCX_P0531 -->
Export form to PDF: only export Department managers, GM, DGM ‘s signatures
<!-- DOCX_P0532 -->
Filter report by
<!-- DOCX_P0533 -->
Any other reports.
<!-- DOCX_P0534 -->
##### Group Travel Request Setting
<!-- DOCX_P0535 -->
Report List các group travel request, including some summary information and status. Separated by all Request or list belong to logged user.
<!-- DOCX_P0537 -->
#### Training Request Management
<!-- DOCX_P0538 -->
##### Approval workflow:
<!-- DOCX_P0539 -->
The Training Request uses a Generic Full Level Approval Workflow above.
<!-- DOCX_P0540 -->
After final approval, the Training Request is sent to HR Manager (Administration Dept Manager) for review.
<!-- DOCX_P0541 -->
##### General Requirements:
<!-- DOCX_P0542 -->
Approved Training Request days will automatically be added into monthly Timesheet.
<!-- DOCX_P0543 -->
Training Request must record travel continuous dates.
<!-- DOCX_P0544 -->
Training dates do not include day-off (weekend/alternative leave day) and public holidays (does not appear in Timesheet), however, staff still has allowance for those day.
<!-- DOCX_P0545 -->
Other information:
<!-- DOCX_P0546 -->
Passport required?
<!-- DOCX_P0547 -->
Visa required ?
<!-- DOCX_P0548 -->
Air ticket required?
<!-- DOCX_P0549 -->
Car / Hydrofoil required?
<!-- DOCX_P0550 -->
Accommodation required ? How many days?
<!-- DOCX_P0551 -->
Allowance days?
<!-- DOCX_P0552 -->
Training Request cancellation will cancel the whole business trip. Staff need to raise another Travel Request instead of editing approved one.
<!-- DOCX_P0553 -->
Note: if offshore staff go training, need to add allowance = 100% basic salary to salary
<!-- DOCX_P0554 -->
##### Email notification
<!-- DOCX_TABLE_005 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | Next approver | Originator |
| Approve - escalate to next approver | Next approver | Originator, approver have just action |
| Reject | Originator | All approvers has been involved |
| Final Approve | HR Manager | Originator, approver have just action, all HR personnel. |
| Recall | Originator | All approvers has been involved |
| Cancel | Originator | All approvers has been involved |
| HR reviewed | Originator | HR Manager, all HR personnel. |
<!-- DOCX_P0555 -->
##### Reports
<!-- DOCX_P0556 -->
Each staff can see list of self’s Training Request applications in each years
<!-- DOCX_P0557 -->
Filter by status of training request (approved, disapproved, saved…) by department, by company, by year, by type of employee
<!-- DOCX_P0558 -->
Export form to PDF
<!-- DOCX_P0559 -->
##### Setting
<!-- DOCX_P0560 -->
HRM/AM position (not role because it will be copied when new one coming)
<!-- DOCX_P0561 -->
HR roles
<!-- DOCX_P0562 -->
#### Group Training Request Management
<!-- DOCX_P0563 -->
##### Approval workflow:
<!-- DOCX_P0564 -->
The Group Training Request uses a Generic Full Level Approval Workflow above for each of the travelling staff.
<!-- DOCX_P0565 -->
Each supervisor and manager only needs to approve once for all staff that are under his/her management.
<!-- DOCX_P0566 -->
If any supervisor and manager reject the Group Travel Request, the whole request is rejected and comes back to originator.
<!-- DOCX_P0568 -->
##### General Requirements:
<!-- DOCX_P0569 -->
Approved Group Training Request days will automatically be added into monthly Timesheet of each participant.
<!-- DOCX_P0570 -->
Group Training Request must record travel continuous dates.
<!-- DOCX_P0571 -->
Group Training dates include day-off (weekend/alternative leave day) and public holidays, but staff still has allowance. Currently, Staff Policy of HLHV include training & business trip on weekend or public holidays without OT payment
<!-- DOCX_P0572 -->
Other information:
<!-- DOCX_P0573 -->
Passport required?
<!-- DOCX_P0574 -->
Visa required ?
<!-- DOCX_P0575 -->
Air ticket required?
<!-- DOCX_P0576 -->
Car / Hydrofoil required?
<!-- DOCX_P0577 -->
Accommodation required ? How many days?
<!-- DOCX_P0578 -->
Allowance days?
<!-- DOCX_P0579 -->
Group Training Request cancellation will cancel the whole business trip. Originator need to raise another Travel Request instead of editing approved one.
<!-- DOCX_P0580 -->
##### Email notification
<!-- DOCX_TABLE_006 -->
| Event | To | CC |
| --- | --- | --- |
| Submit | All Next approver | Originator, all participant staff. |
| Approve - escalate to next approver | Next approver | Originator, approver have just action, all participant staffs under the approver. |
| Reject | Originator | Originator, all participant staff, all approvers have been involved |
| Final Approve | HR/ADM Manager | Originator, all participant staff, all approvers have been involved |
| HR/ADM Manager reviewed | originator | Originator, all participant staff |
| Recall | Originator | All approvers have been involved, all participant staff |
| Cancel | Originator | All approvers have been involved. all participant staff |
<!-- DOCX_P0581 -->
##### Reports
<!-- DOCX_P0582 -->
Each staff can see list of self’s Group Travel Request applications in each years
<!-- DOCX_P0583 -->
Each staff can see list of self’s originated Group Travel Request applications in each year
<!-- DOCX_P0584 -->
Export form to PDF: only export Department managers, GM, DGM ‘s signatures
<!-- DOCX_P0585 -->
##### Setting
<!-- DOCX_P0586 -->
##### Some Setting if applicable
<!-- DOCX_P0587 -->
#### Timesheet Management
<!-- DOCX_P0588 -->
##### Approval workflow:
<!-- DOCX_P0589 -->
Timesheet management use To Line Manager Approval Workflow (see above section).
<!-- DOCX_P0590 -->
##### General Requirements:
<!-- DOCX_P0591 -->
Leave, Overtime, Training and Travel days (hours) will automatically be added into individual monthly Timesheet.
<!-- DOCX_P0592 -->
Staff is required to input appropriate number of hours of other man-hour types for each day in monthly timesheet. Weekend/alternative day off and public holidays are optional.
<!-- DOCX_P0593 -->
A normal onshore man-day is 8 hours from 8:00 am to 17:00pm (not include 1 hour lunch break). Any other man-hour outside this period is Overtime.
<!-- DOCX_P0594 -->
A normal offshore man-day is 12 hours.
<!-- DOCX_P0595 -->
Off-shore night shift is from 18:00pm to 06:00am next day. For HLHV, if offshore staff working for period from 22:00PM to 6:00AM besides working normal daytime will be recorded in night OT)
<!-- DOCX_P0596 -->
The application must calculate total onshore man-hours and offshore man-days beside overtime (OT) man-hours.
<!-- DOCX_P0597 -->
There are many timesheet rows & must have a function to enable which row a staff can use.
<!-- DOCX_P0598 -->
Timesheet report and PDF export should only show rows that have data.
<!-- DOCX_P0599 -->
Identify the working hours for HL & HV & other partners
<!-- DOCX_P0601 -->
##### On-shore man-hour types:
<!-- DOCX_P0602 -->
Normal Working
<!-- DOCX_P0603 -->
Business Trip
<!-- DOCX_P0604 -->
Mandatory training / meeting / working on-shore: Only apply to off-shore based staff.
<!-- DOCX_P0605 -->
Non-mandatory training / workshop and others: Only apply to off-shore based staff.
<!-- DOCX_P0606 -->
Outing / Team building
<!-- DOCX_P0607 -->
Compensation Leave
<!-- DOCX_P0608 -->
Compassionate Leave
<!-- DOCX_P0609 -->
Unpaid Leave
<!-- DOCX_P0610 -->
Leave paid by SI Fund
<!-- DOCX_P0611 -->
Sick Leave paid by JOC
<!-- DOCX_P0612 -->
Travel day for annual leave
<!-- DOCX_P0613 -->
HR to add more timesheet rows (Hệ thống để sẵn nhiều dòng, ẩn đi thôi, khi cần thì HR unhide ra để sử dụng)
<!-- DOCX_P0614 -->
Overtime (OT): maximum of 40 hours/week, and 200 hours/year.
<!-- DOCX_P0615 -->
##### Off-shore man-hour types:
<!-- DOCX_P0616 -->
Day shift:
<!-- DOCX_P0617 -->
Night shift:
<!-- DOCX_P0618 -->
Extended Working: start from 29th continuous days of working off-shore.
<!-- DOCX_P0619 -->
Off-shore stranded: man-days in which staff is stuck off-shore for any reason apart from working.
<!-- DOCX_P0620 -->
Quarantine: Man-days in which staff is quarantined, such as for COVID-19 counter.
<!-- DOCX_P0621 -->
HR to add more timesheet rows
<!-- DOCX_P0622 -->
Overtime (OT): Maximum of 2 hours / days.
<!-- DOCX_P0623 -->
#### Related functions
<!-- DOCX_P0624 -->
##### Special Days Management
<!-- DOCX_P0625 -->
HR staff can pre-defines special days and their types for each year:
<!-- DOCX_P0626 -->
Public Holidays:
<!-- DOCX_P0627 -->
Alternative workdays:
<!-- DOCX_P0628 -->
Alternative Day-off:
<!-- DOCX_P0629 -->
The pre-defining of special days and any changes to list of special days need to be approved by HR manager.
<!-- DOCX_P0630 -->
##### Personal Signature Management
<!-- DOCX_P0631 -->
Users can edit own profile to upload signature images
<!-- DOCX_P0632 -->
The signature images will be used to add into exported PDF form. This is a kind of electronic signature visually added to documents, but is not digital signature (certificate) that sign and seal e-documents.
<!-- DOCX_P0633 -->
### Payroll Module
<!-- DOCX_P0634 -->
#### Payroll Generation
<!-- DOCX_P0635 -->
A payroll table is generated by HR personnel for all staff. Sample table will be provided.
<!-- DOCX_P0636 -->
Effective Exchange rate at the last day of the month will be used for allowance calculation. ???? (exchange rate is reference, this one may be changed)
<!-- DOCX_P0637 -->
HR can import multiple column to certain payroll from Excel. Việc thêm cột này có khi sẽ làm loạn công thức, vì cột thêm vào chắc chắn sẽ cần được tính toán, việc thêm trước hay thêm sau khi tính toán sẽ làm loạn con số - cần cân nhắc tính năng này. (Nên để Cột có sẵn và HR chỉ thêm thông tin & phải có những chỗ nào đó để HR linh động add cách tính cho số liệu cột vừa thêm như tính thuế PIT không, tính BHXH, BHYT, BHTN, được lấy giá trị 100% hay 150%...)
<!-- DOCX_P0638 -->
#### Data input
<!-- DOCX_P0639 -->
### Salary
<!-- DOCX_P0641 -->
![Embedded DOCX image image9.png](assets-v1/image9.png)
<!-- DOCX_P0642 -->
Record and manage the basic salary history of employee.
<!-- DOCX_P0643 -->
Information management:
<!-- DOCX_P0644 -->
Start date
<!-- DOCX_P0645 -->
End date
<!-- DOCX_P0646 -->
Current salary
<!-- DOCX_P0647 -->
Increase(%)
<!-- DOCX_P0648 -->
New Salary (Current * % increase): user can not verify.
<!-- DOCX_P0649 -->
Note
<!-- DOCX_P0651 -->
### Allowance
<!-- DOCX_P0652 -->
![Embedded DOCX image image10.png](assets-v1/image10.png)
<!-- DOCX_P0653 -->
Description
<!-- DOCX_P0654 -->
Store information of employee’s allowance.
<!-- DOCX_P0655 -->
Support 03 types of payment for allowance: pay in cash, percentage of salary, salary coefficient.
<!-- DOCX_P0656 -->
Depending on each case, the allowance payment could be imposed tax or not.
<!-- DOCX_P0657 -->
Allowance pay from month to month (If “To month” blank, allowance will pay every monthly).
<!-- DOCX_P0658 -->
Calculate payback for allowance in payroll.
<!-- DOCX_P0659 -->
Information management
<!-- DOCX_P0660 -->
Input
<!-- DOCX_P0661 -->
Method (Cash – % sal - Coef)
<!-- DOCX_P0662 -->
From month – To month
<!-- DOCX_P0663 -->
Sign date: Date will change allowance record.
<!-- DOCX_P0664 -->
Effective date: Date will pay allowance.
<!-- DOCX_P0665 -->
Ex: Payroll of July 2008.
<!-- DOCX_P0666 -->
Mobile allowance, from Jan - 2008 to Jun-2008 was $100. sign date and month effective was Jan-2008. New Decision for Mobile allowance signed on 01-Jun-2008, effective month from Mar-2008, increase $150. System calculate difference of each Mar, Apr, May, Jun 2008. After that,system plus for Jul 2008. Note, calculate PIT for each month.
<!-- DOCX_P0667 -->
{Phụ cấp=>Công ty trả khoản thuế tăng do phụ cấp và sẽ trả theo tháng tăng.
<!-- DOCX_P0668 -->
Lương => nhân viên trả khoản thuế tăng do phụ cấp và sẽ trả theo tháng tăng}
<!-- DOCX_P0669 -->
Amount
<!-- DOCX_P0670 -->
Date
<!-- DOCX_P0671 -->
PIT?
<!-- DOCX_P0672 -->
To PR?
<!-- DOCX_P0673 -->
Allowance type
<!-- DOCX_P0674 -->
Note
<!-- DOCX_P0675 -->
Grid
<!-- DOCX_P0676 -->
Seq
<!-- DOCX_P0677 -->
From (month)
<!-- DOCX_P0678 -->
To (month)
<!-- DOCX_P0679 -->
Allowance type
<!-- DOCX_P0680 -->
Method
<!-- DOCX_P0681 -->
Amount
<!-- DOCX_P0682 -->
Units
<!-- DOCX_P0683 -->
To PR
<!-- DOCX_P0684 -->
PIT
<!-- DOCX_P0685 -->
Note
<!-- DOCX_P0686 -->
Select
<!-- DOCX_P0687 -->
### Allowance list
<!-- DOCX_P0688 -->
![Embedded DOCX image image11.png](assets-v1/image11.png)
<!-- DOCX_P0689 -->
Purpose:
<!-- DOCX_P0690 -->
Filter data by conditions.
<!-- DOCX_P0691 -->
Show searching data in grid.
<!-- DOCX_P0692 -->
Support export to excel
<!-- DOCX_P0693 -->
Delete allowance inform.
<!-- DOCX_P0694 -->
Information management:
<!-- DOCX_P0695 -->
Conditions
<!-- DOCX_P0696 -->
Emp ID
<!-- DOCX_P0697 -->
Full Name
<!-- DOCX_P0698 -->
Company
<!-- DOCX_P0699 -->
Corp
<!-- DOCX_P0700 -->
Department
<!-- DOCX_P0701 -->
Section
<!-- DOCX_P0702 -->
Status (Active - Termination - All)
<!-- DOCX_P0703 -->
Allowance type
<!-- DOCX_P0704 -->
From month… To month…
<!-- DOCX_P0705 -->
Grid
<!-- DOCX_P0706 -->
Seq
<!-- DOCX_P0707 -->
Emp ID
<!-- DOCX_P0708 -->
Full Name
<!-- DOCX_P0709 -->
From
<!-- DOCX_P0710 -->
To
<!-- DOCX_P0711 -->
Allowance type
<!-- DOCX_P0712 -->
Method
<!-- DOCX_P0713 -->
Amount
<!-- DOCX_P0714 -->
Units
<!-- DOCX_P0715 -->
To PR
<!-- DOCX_P0716 -->
PIT
<!-- DOCX_P0717 -->
### Salary Adjust detail
<!-- DOCX_P0718 -->
![Embedded DOCX image image12.png](assets-v1/image12.png)
<!-- DOCX_P0719 -->
Description:
<!-- DOCX_P0720 -->
Manage the information of salary adjustment.
<!-- DOCX_P0721 -->
There’re 02 types of adjustment: Add to salary or Deduct to salary
<!-- DOCX_P0722 -->
Adjust to Payroll month.
<!-- DOCX_P0723 -->
Support data to excel.
<!-- DOCX_P0724 -->
Information management
<!-- DOCX_P0725 -->
Input data
<!-- DOCX_P0726 -->
Add/ subtract (Add – subtract)
<!-- DOCX_P0727 -->
PIT
<!-- DOCX_P0728 -->
Adjustment type
<!-- DOCX_P0729 -->
Amount
<!-- DOCX_P0730 -->
PR month
<!-- DOCX_P0731 -->
Note
<!-- DOCX_P0732 -->
Grid
<!-- DOCX_P0733 -->
Seq
<!-- DOCX_P0734 -->
Month
<!-- DOCX_P0735 -->
Adjustment type
<!-- DOCX_P0736 -->
Add/subtract
<!-- DOCX_P0737 -->
Amount
<!-- DOCX_P0738 -->
PIT
<!-- DOCX_P0739 -->
Note
<!-- DOCX_P0740 -->
### Salary adjust list
<!-- DOCX_P0741 -->
![Embedded DOCX image image13.png](assets-v1/image13.png)
<!-- DOCX_P0742 -->
Description:
<!-- DOCX_P0743 -->
Filter data by conditions.
<!-- DOCX_P0744 -->
Show searching data in grid.
<!-- DOCX_P0745 -->
Select Records in gird to view detail.
<!-- DOCX_P0746 -->
Support export data to excel.
<!-- DOCX_P0747 -->
Information management:
<!-- DOCX_P0748 -->
Conditions
<!-- DOCX_P0749 -->
Emp ID
<!-- DOCX_P0750 -->
Full name
<!-- DOCX_P0751 -->
Company
<!-- DOCX_P0752 -->
Corp
<!-- DOCX_P0753 -->
Department
<!-- DOCX_P0754 -->
Section
<!-- DOCX_P0755 -->
Add/subtract
<!-- DOCX_P0756 -->
Adjustment type
<!-- DOCX_P0757 -->
PR month
<!-- DOCX_P0758 -->
Grid
<!-- DOCX_P0759 -->
Seq
<!-- DOCX_P0760 -->
Emp ID
<!-- DOCX_P0761 -->
Full name
<!-- DOCX_P0762 -->
PR month
<!-- DOCX_P0763 -->
Adjustment type
<!-- DOCX_P0764 -->
Add/ subtract
<!-- DOCX_P0765 -->
Amount
<!-- DOCX_P0766 -->
PIT
<!-- DOCX_P0767 -->
### Bonus
<!-- DOCX_P0768 -->
#### Special bonus
<!-- DOCX_P0769 -->
Version: 1.0 Priority: 1
<!-- DOCX_P0770 -->
![Embedded DOCX image image14.png](assets-v1/image14.png)
<!-- DOCX_P0771 -->
Description:
<!-- DOCX_P0772 -->
Manage the Bonus Information of employees.
<!-- DOCX_P0773 -->
Support 03 types of Bonus payment: in cash, percent by salary, Coefficient
<!-- DOCX_P0774 -->
Support export data to excel
<!-- DOCX_P0775 -->
Net/Gross. (Net=> Company pay. Gross=> Employee pay)
<!-- DOCX_P0776 -->
Information management:
<!-- DOCX_P0777 -->
Thông tin màn hình nhập liệu
<!-- DOCX_P0778 -->
Bonus type (Special)
<!-- DOCX_P0779 -->
Method(Cash - % Salary - Coef)
<!-- DOCX_P0780 -->
Date
<!-- DOCX_P0781 -->
Amount
<!-- DOCX_P0782 -->
Ref Month
<!-- DOCX_P0783 -->
PRMonth
<!-- DOCX_P0784 -->
Note
<!-- DOCX_P0785 -->
PIT
<!-- DOCX_P0786 -->
Pay to Salary
<!-- DOCX_P0787 -->
Thông tin trên lưới
<!-- DOCX_P0788 -->
Seq
<!-- DOCX_P0789 -->
Emp ID
<!-- DOCX_P0790 -->
Full Name
<!-- DOCX_P0791 -->
Date
<!-- DOCX_P0792 -->
Bonus type
<!-- DOCX_P0793 -->
Ref month
<!-- DOCX_P0794 -->
PR month
<!-- DOCX_P0795 -->
Amount
<!-- DOCX_P0796 -->
Note
<!-- DOCX_P0797 -->
#### Bonus list
<!-- DOCX_P0798 -->
![Embedded DOCX image image15.png](assets-v1/image15.png)
<!-- DOCX_P0799 -->
Description:
<!-- DOCX_P0800 -->
Filter data by conditions.
<!-- DOCX_P0801 -->
Show searching data in grid.
<!-- DOCX_P0802 -->
Support export to excel
<!-- DOCX_P0803 -->
Information management:
<!-- DOCX_P0804 -->
Conditions
<!-- DOCX_P0805 -->
Emp ID
<!-- DOCX_P0806 -->
Full Name
<!-- DOCX_P0807 -->
Company
<!-- DOCX_P0808 -->
Corp
<!-- DOCX_P0809 -->
Department
<!-- DOCX_P0810 -->
Section
<!-- DOCX_P0811 -->
Status(Active – Termination – All)
<!-- DOCX_P0812 -->
From date – to date
<!-- DOCX_P0813 -->
Bonus type
<!-- DOCX_P0814 -->
PR Month
<!-- DOCX_P0815 -->
Grid
<!-- DOCX_P0816 -->
Seq
<!-- DOCX_P0817 -->
Date
<!-- DOCX_P0818 -->
Emp ID
<!-- DOCX_P0819 -->
Full Name
<!-- DOCX_P0820 -->
Bonus Type
<!-- DOCX_P0821 -->
Ref Month
<!-- DOCX_P0822 -->
PR Month
<!-- DOCX_P0823 -->
Amount
<!-- DOCX_P0824 -->
#### 13th Bonus
<!-- DOCX_P0825 -->
Process:
<!-- DOCX_P0826 -->
Direct Hire:
<!-- DOCX_P0827 -->
A year have 2 periods, in Jan and Aug.
<!-- DOCX_P0828 -->
Base on gross basic salary of month divide in two. Ex: first bonus will be paid in Jan salary, second bonus will be paid in August salary.
<!-- DOCX_P0829 -->
Display bonus in payroll of Jan and Aug, after Allowance column.
<!-- DOCX_P0830 -->
Staff working before 31-Jan and 31-Aug calculate bonus. If staff work after the first bonus payment, they will get the prorated bonus for the working time during a year in the second bonus payment. if staff work after 2nd bonus payment, they will get the prorated bonus with the working year in the 1st bonus payment of the following year.
<!-- DOCX_P0832 -->
![Embedded DOCX image image16.png](assets-v1/image16.png)
<!-- DOCX_P0833 -->
Information management:
<!-- DOCX_P0834 -->
Calculate bonus & view data by conditions.
<!-- DOCX_P0835 -->
Bonus period, a year have 2 periods (Jan and Aug)
<!-- DOCX_P0836 -->
Year
<!-- DOCX_P0837 -->
Grid
<!-- DOCX_P0838 -->
EmpID
<!-- DOCX_P0839 -->
Full Name
<!-- DOCX_P0840 -->
Department
<!-- DOCX_P0841 -->
Start Date
<!-- DOCX_P0842 -->
Amount
<!-- DOCX_P0843 -->
#### Performance bonus
<!-- DOCX_P0844 -->
Process:
<!-- DOCX_P0845 -->
Bonus table:
<!-- DOCX_TABLE_007 -->
| ID | Full Name | Type | % Bonus | Bonus Amount | Amount |
| --- | --- | --- | --- | --- | --- |
| 01 | Trần Văn A | A | 100% | 200$ | $ |
<!-- DOCX_P0846 -->
% Bonus: according to master list, Allow modify.
<!-- DOCX_P0847 -->
Select bonus month (in rule, 1 bonus for 1 year)
<!-- DOCX_P0848 -->
Input seniority. If seniority is not full year working, bonus amount will be prorated with working time in a year
<!-- DOCX_P0849 -->
Information management:
<!-- DOCX_P0850 -->
Calculate bonus và view data by coditions.
<!-- DOCX_P0851 -->
Bonus month(mm/yyyy), according to Net Take Home.
<!-- DOCX_P0852 -->
Seniority (month), allow input.
<!-- DOCX_P0853 -->
Type (5 type – A,B,C,D,E). allow input.
<!-- DOCX_P0854 -->
% bonus: according to Type (system setup), allow input.
<!-- DOCX_P0855 -->
Grid
<!-- DOCX_P0856 -->
EmpID
<!-- DOCX_P0857 -->
Full Name
<!-- DOCX_P0858 -->
Department
<!-- DOCX_P0859 -->
Start Date
<!-- DOCX_P0860 -->
Type (assign default value – allow input)
<!-- DOCX_P0861 -->
% Bonus (assign default value – allow input)
<!-- DOCX_P0862 -->
Net Taken Home
<!-- DOCX_P0863 -->
Bonus Amount
<!-- DOCX_P0864 -->
### Payroll
<!-- DOCX_P0865 -->
#### Direct Hire
<!-- DOCX_P0866 -->
![Embedded DOCX image image17.png](assets-v1/image17.png)
<!-- DOCX_P0868 -->
[Rate]: Rate of Exchange. Set up from Master list.
<!-- DOCX_P0869 -->
[Standard working hours]: Default is 22 days (PR parameters). => adjust to the actual working of the month
<!-- DOCX_P0870 -->
[Tran]: Mức vượt trần BHXH, defalut 50,600,000 VND (PR parameters)
<!-- DOCX_P0871 -->
[Rate_SI]: rate of exchange USD(Insurance).
<!-- DOCX_TABLE_008 -->
| Seq |  | ColumnName | Formular | Description |
| --- | --- | --- | --- | --- |
| (a) |  | No |  | Sequence. No group. |
| (b) |  | Code |  | Emp ID |
| (c) |  | Full Name |  |  |
| (d) |  | Month | (Số ngày làm việc)/ (Working Hours) |  |
| (e) | Basic Salary | USD |  | Review “Basic Salary” function. |
| (f) |  | VND | Round((e) * (Rate),2) | Basic salary, convert to VND. |
| (g) |  | SI(5%) | =IF([e]>([ tran]/[Rate_SI]),(([tran]/ [Rate_SI])*5%),[e]*5%) | SI Amount. |
|  |  | HI(1%) | [e]*1% | Health insurance amount. |
|  |  | OT | Round([OT amount]* ([e]/176),2) | OT Amount, take OT of Previous month. Ex: OT of Jun will take OT of May. |
| (i) | Taxable Salary | USD | ROUND([e]-[g]-[HI]+[OT],2) |  |
| (j) |  | VND | ROUND([i]*[rate],2) |  |
| (k) | PIT on Salary | VND | PIT(j) | PIT |
|  |  | USD | ROUND([k]/[rate],2) | Convert to USD |
| (l) | Net Salary | VND | ROUND([j]-[k],2) |  |
| (m) |  | USD | ROUND([l]/[rate],2) |  |
| (n) | Allow |  |  | Total Allowance.Employee must be paid PIT. |
| (p) | Net-Take-Home | USD | [m]+[n] |  |
| (q) |  | VND | ROUND([p]*[rate],2) |  |
| [qq] | Gross-up for Taxable income | VND | PIT([q])+ [q] |  |
|  |  | USD | ROUND([qq]/[rate],2) |  |
|  | PIT Payable |  | ROUND(([qq]-[q])/[rate],2) |  |
| (r) | Company Contribution | SI(15%) | IF([e]>([tran]/[rate_SI]),([tran]/[rate_SI])*15%,[e]*15%) |  |
| (s) |  | HI(2%) | [e]*0.02 |  |
<!-- DOCX_P0872 -->
Set up the “payback” table the same to monthly payroll. Just calculate the difference. Payback calculation make each month.
<!-- DOCX_P0873 -->
Salary Milestone base on 20th of each month.
<!-- DOCX_P0874 -->
Maternity leave: Disappear on payroll in 6 months/7 months if staff give birth of 2nd child.
<!-- DOCX_P0875 -->
Only Direct Hire employee.
<!-- DOCX_P0876 -->
SI milestone is 15th.
<!-- DOCX_P0877 -->
{Nhân viên thôi việc nằm trong bảng lương, tính đúng theo số ngày làm việc của nhân viên
<!-- DOCX_P0878 -->
Nhân viên thử việc vẫn tính lương nhưng không trừ BHXH-BHYT (2 tháng). Nếu hợp đồng ký ngày làm việc quá 15 ngày thì vẩn tính trọn BHXH –BHYT}
<!-- DOCX_P0879 -->
#### Quyết toán thuế cuối năm
<!-- DOCX_P0880 -->
Tính trọn năm, không làm quyết toán đối với nhân viên không làm trọn năm.
<!-- DOCX_P0881 -->
Trọn năm chia 12 tháng.
<!-- DOCX_P0882 -->
Quyết toán thuế cuối năm, dựa trên cột TaxableIncome + Performance bonus năm hiện tại - Performance bonus năm trước (có thể thêm những cột để input data nếu nhân viên nhận allowance/bonus bằng voucher ngoài bảng lương để cộng vào Taxable income để quyết toán thuế)
<!-- DOCX_P0883 -->
Chì quyết toán cho người đủ 12 tháng. (Vẫn thể hiện bảng thuế đã đóng riêng cho những người không đủ 12 tháng)
<!-- DOCX_P0884 -->
#### FIN Verification
<!-- DOCX_P0885 -->
When HR is done with payroll table, he/she will send the payroll to FIN personnel for verification.
<!-- DOCX_P0886 -->
The payroll is sealed and no change can be made after submitting.
<!-- DOCX_P0887 -->
HR => HR Supervisor => Admin Manager => PIC in Finance => DFM => FM
<!-- DOCX_P0888 -->
#### Pay slip
<!-- DOCX_P0889 -->
When payroll has been verified. HR can decide to send payslip to appropriate staff via email.
<!-- DOCX_P0890 -->
HR can track whether pay slips of a payroll have been sent to staff.
<!-- DOCX_P0891 -->
#### Reports
<!-- DOCX_P0892 -->
History of salary of a staff/all staff by time
<!-- DOCX_P0893 -->
Report by Month/year/department/company
<!-- DOCX_P0894 -->
Summary
<!-- DOCX_P0895 -->
#### Setting
<!-- DOCX_P0896 -->
Be able to assign staff to FIN Payroll verification role.
<!-- DOCX_P0898 -->
#### Related functions
<!-- DOCX_P0899 -->
##### Exchange Rate Management
<!-- DOCX_P0900 -->
Exchange rates are input by Finance personnel (or HR) whenever there is a change.
<!-- DOCX_P0901 -->
Each Exchange rate will have effective date.
<!-- DOCX_P0902 -->
Latest effective exchange rate within a certain period will be used for calculation for that period.
<!-- DOCX_P0903 -->
### Data Migration from Old iHRp
<!-- DOCX_P0904 -->
Staff information
<!-- DOCX_P0905 -->
Salary and Allowance history
<!-- DOCX_P0906 -->
JD library
<!-- DOCX_P0907 -->
Staff work experience
<!-- DOCX_P0908 -->
Staff education qualifications
<!-- DOCX_P0909 -->
Dependent information
<!-- DOCX_P0910 -->
Timesheet
<!-- DOCX_P0911 -->
Leave
<!-- DOCX_P0912 -->
OT
<!-- DOCX_P0913 -->
### System Requirement
<!-- DOCX_P0914 -->
Any approval, review … must be certified by digital signature (can be internal CA or Government licensed CA)
<!-- DOCX_P0915 -->
## Task Management
<!-- DOCX_P0916 -->
### Core Objectives of the Task Management Application
<!-- DOCX_P0917 -->
The application should help users:
<!-- DOCX_P0918 -->
Plan, assign, track, and complete work efficiently
<!-- DOCX_P0919 -->
Improve personal and team productivity
<!-- DOCX_P0920 -->
Provide transparency for progress, ownership, and deadlines
<!-- DOCX_P0922 -->
### Core Functional Modules
<!-- DOCX_P0924 -->
#### Task Management (Core Module)
<!-- DOCX_P0925 -->
#### Key Functions
<!-- DOCX_P0926 -->
Create, view, update, delete tasks
<!-- DOCX_P0927 -->
Assign tasks to one staff as Person-in-Charge. There may be multiple supporters for the main PIC.
<!-- DOCX_P0928 -->
Assign tasks to multiple PICs will create multiple tasks with the same information.
<!-- DOCX_P0929 -->
Set due dates, priorities, and statuses
<!-- DOCX_P0930 -->
Task descriptions with rich text
<!-- DOCX_P0931 -->
Attach files, links, and references
<!-- DOCX_P0932 -->
Comments and activity log
<!-- DOCX_P0933 -->
Task dependencies (blocking / related tasks)
<!-- DOCX_P0934 -->
Be able to create task related to Documents in Document Administration System. Can access document information from task view.
<!-- DOCX_P0935 -->
#### Task Attributes
<!-- DOCX_TABLE_009 -->
| Attribute | Description |
| --- | --- |
| Title | Short task name |
| Description | Detailed instructions |
| Assignee(s) | Who is responsible |
| Status | To Do / In Progress / Review / Done |
| Priority | Low / Medium / High / Critical |
| Due Date | Deadline |
| Estimate / Actual | Time tracking |
| Tags / Labels | Categorization |
| Parent / Subtasks | Breakdown of work |
<!-- DOCX_P0937 -->
#### Workflow
<!-- DOCX_P0938 -->
Default Workflow
<!-- DOCX_P0939 -->
Backlog / To Do
<!-- DOCX_P0940 -->
In Progress
<!-- DOCX_P0941 -->
Review / QA
<!-- DOCX_P0942 -->
Done
<!-- DOCX_P0943 -->
Archived
<!-- DOCX_P0944 -->
Advanced Features
<!-- DOCX_P0945 -->
Custom workflows per project
<!-- DOCX_P0946 -->
Required approvals for status transitions
<!-- DOCX_P0947 -->
Automation rules (e.g., “When moved to Done → notify Project Manager”)
<!-- DOCX_P0948 -->
Requirements
<!-- DOCX_P0949 -->
Fully configurable states
<!-- DOCX_P0950 -->
History tracking for every status change
<!-- DOCX_P0951 -->
SLA or due date validation rules
<!-- DOCX_P0953 -->
#### Views & Organization
<!-- DOCX_P0954 -->
Task Views
<!-- DOCX_P0955 -->
List View (table)
<!-- DOCX_P0956 -->
Kanban Board
<!-- DOCX_P0957 -->
Calendar View
<!-- DOCX_P0958 -->
Timeline / Gantt View
<!-- DOCX_P0959 -->
Personal “My Tasks” view
<!-- DOCX_P0960 -->
Filtering & Sorting
<!-- DOCX_P0961 -->
By assignee
<!-- DOCX_P0962 -->
By status
<!-- DOCX_P0963 -->
By priority
<!-- DOCX_P0964 -->
By due date
<!-- DOCX_P0965 -->
By project or tag
<!-- DOCX_P0966 -->
Requirements
<!-- DOCX_P0967 -->
User-saved views
<!-- DOCX_P0968 -->
Default views by role
<!-- DOCX_P0970 -->
### Detailed Task Workflow (End-to-End)
<!-- DOCX_P0971 -->
### Step 1: Task Creation
<!-- DOCX_P0972 -->
Task is created manually or via automation
<!-- DOCX_P0973 -->
Assigned to a user or left unassigned
<!-- DOCX_P0974 -->
Added to a project or personal backlog
<!-- DOCX_P0975 -->
### Step 2: Planning
<!-- DOCX_P0976 -->
Task is refined (description, attachments)
<!-- DOCX_P0977 -->
Subtasks are broken down
<!-- DOCX_P0978 -->
Dependencies defined
<!-- DOCX_P0979 -->
Due date and priority set
<!-- DOCX_P0980 -->
### Step 3: Execution
<!-- DOCX_P0981 -->
Assignee moves task to “In Progress”
<!-- DOCX_P0982 -->
Time tracking starts (manual or automatic)
<!-- DOCX_P0983 -->
Comments and progress updates added
<!-- DOCX_P0984 -->
### Step 4: Review / Approval
<!-- DOCX_P0985 -->
Task moved to “Review”
<!-- DOCX_P0986 -->
Reviewer notified
<!-- DOCX_P0987 -->
Changes requested or approved
<!-- DOCX_P0988 -->
### Step 5: Completion
<!-- DOCX_P0989 -->
Task marked “Done”
<!-- DOCX_P0990 -->
Completion date recorded
<!-- DOCX_P0991 -->
Notifications sent
<!-- DOCX_P0992 -->
Task becomes read-only (optional)
<!-- DOCX_P0993 -->
### Step 6: Reporting & Archival
<!-- DOCX_P0994 -->
Task contributes to reports and analytics
<!-- DOCX_P0995 -->
Archived after defined period
<!-- DOCX_P0998 -->
### Collaboration & Communication
<!-- DOCX_P0999 -->
### Functions
<!-- DOCX_P1000 -->
Task and project comments
<!-- DOCX_P1001 -->
Real-time notifications
<!-- DOCX_P1002 -->
Activity feed
<!-- DOCX_P1003 -->
Email / push notifications
<!-- DOCX_P1004 -->
Requirements
<!-- DOCX_P1005 -->
Configurable notification settings
<!-- DOCX_P1006 -->
Noisy vs important notification distinction
<!-- DOCX_P1008 -->
### Reporting & Analytics
<!-- DOCX_P1009 -->
### Standard Reports
<!-- DOCX_P1010 -->
Task completion rate
<!-- DOCX_P1011 -->
Overdue tasks
<!-- DOCX_P1012 -->
Productivity per user/team
<!-- DOCX_P1013 -->
Time spent vs estimated
<!-- DOCX_P1014 -->
Project progress
<!-- DOCX_P1015 -->
### Advanced Analytics
<!-- DOCX_P1016 -->
Burndown charts
<!-- DOCX_P1017 -->
Velocity tracking
<!-- DOCX_P1018 -->
Bottleneck identification
<!-- DOCX_P1019 -->
Workload balancing
<!-- DOCX_P1020 -->
Requirements
<!-- DOCX_P1021 -->
Export to Excel/PDF
<!-- DOCX_P1022 -->
Role-based visibility
<!-- DOCX_P1023 -->
Real-time and historical views
<!-- DOCX_P1025 -->
Natural language task creation
<!-- DOCX_P1026 -->
Risk detection for overdue projects
<!-- DOCX_P1028 -->
### Non-Functional Requirements
<!-- DOCX_P1029 -->
### Performance
<!-- DOCX_P1030 -->
Fast task load (< 2 seconds)
<!-- DOCX_P1031 -->
### Security
<!-- DOCX_P1032 -->
Permission enforcement
<!-- DOCX_P1033 -->
Compliance (ISO, SOC2, GDPR if needed)
<!-- DOCX_P1034 -->
### Usability
<!-- DOCX_P1035 -->
Mobile-friendly UI
<!-- DOCX_P1036 -->
Accessibility (WCAG)
<!-- DOCX_P1037 -->
Offline mode (optional)
<!-- DOCX_P1038 -->
## Document Administration System
<!-- DOCX_P1039 -->
### Key Features:
<!-- DOCX_P1040 -->
Register new documents in the system to generate a document reference number.
<!-- DOCX_P1041 -->
Allow file uploads to registered documents for future retrieval.
<!-- DOCX_P1042 -->
### Incoming Documents:
<!-- DOCX_P1043 -->
Periodically check for emails every hour; if a new email arrives (specifically from the fax system, where each email represents a received fax as a PDF attachment), register it as an incoming document.
<!-- DOCX_P1044 -->
The system generates a document reference number using a predefined format.
<!-- DOCX_P1045 -->
Automatically access email to get incoming fax attachments, then use AI to read the incoming document and populate sender information by matching it against the existing partner list ("External Entities").
<!-- DOCX_P1046 -->
Notify the Director's secretary (a user assigned the "Director's Secretary" role) via email about the new document.
<!-- DOCX_P1047 -->
The secretary opens the document record, reviews the PDF attachment, corrects any data entry errors, selects the recipient departments (from a predefined list), and saves the record.
<!-- DOCX_P1048 -->
Departments included in the recipient list gain access to the document's details.
<!-- DOCX_P1049 -->
### Outgoing Documents:
<!-- DOCX_P1050 -->
Department secretaries register outgoing documents in the system and enter relevant information, including the recipient partner ("External Entities").
<!-- DOCX_P1051 -->
The system automatically generates an outgoing document reference number using a predefined format.
<!-- DOCX_P1052 -->
The secretary must edit the document details, attach the PDF file, and update the status to "Distributed."
<!-- DOCX_P1053 -->
### Internal Documents:
<!-- DOCX_P1054 -->
Department secretaries register internal documents in the system and enter the relevant information. These documents are not sent externally but are distributed to the company's leadership team.
<!-- DOCX_P1055 -->
The system automatically generates a document reference number using a predefined format.
<!-- DOCX_P1056 -->
The secretary must edit the document details, attach the PDF file, and update the status to "Distributed."
<!-- DOCX_P1057 -->
### Partner Management ("External Entities"):
<!-- DOCX_P1058 -->
Partners are defined as external businesses, organizations, or government agencies. Created within the system, including: full name of the partner organization, abbreviation, contact person, contact details, phone number, and email.
<!-- DOCX_P1059 -->
This partner list supports CRUD operations, but uses soft deletion; permanent deletion is not permitted.
<!-- DOCX_P1060 -->
### Data Migration
<!-- DOCX_P1061 -->
Migrate all data from old Document Administration System from current e-Office system.
<!-- DOCX_P1062 -->
## Procurement Management
<!-- DOCX_P1063 -->
### Workflow
<!-- DOCX_P1064 -->
The procurement workflow is:
<!-- DOCX_P1065 -->
Staff fill Order Requisition (OR) form, with information about scope of work, required date, budget estimation, then submit to direct supervisor.
<!-- DOCX_P1066 -->
Direct supervisor approve, the OR escalate to Deputy Line Manager
<!-- DOCX_P1067 -->
Deputy Line Manager approve, the OR escalate to Line Manager.
<!-- DOCX_P1068 -->
Line Manager approve, the OR send to Contract & Procurement (C&P) Manager. System generate OR Number
<!-- DOCX_P1069 -->
C&P Manager assign person-in-charge (PIC).
<!-- DOCX_P1070 -->
PIC process the Order Requisition, update status, update 1 or more Purchase Order number that link to the OR.
<!-- DOCX_P1071 -->
PIC close the OR when done procurement process.
<!-- DOCX_P1072 -->
### General Requirement
<!-- DOCX_P1073 -->
Email notification for each of the event.
<!-- DOCX_P1074 -->
Restrict access to certain OR that user involved only.
<!-- DOCX_P1075 -->
Staff can cancel the OR anytime, email notification will be sent to all involved individuals.
<!-- DOCX_P1076 -->
If any supervisor, manager disapproves the OR, it will be back to originator, email notification is sent to all involved individuals.
<!-- DOCX_P1077 -->
Allow multiple upload to the OR form.
<!-- DOCX_P1078 -->
C&P Manager can see report of current on-going OR of each C&P staff.
<!-- DOCX_P1079 -->
GM, DGM, C&P Manager can see report of all ORs, filtered by their status.
<!-- DOCX_P1080 -->
### Data Migration
<!-- DOCX_P1081 -->
Must migrate all data from old Order Requisition module in e-Office app.
<!-- DOCX_P1082 -->
## Dashboard
<!-- DOCX_P1083 -->
### General Requirements
<!-- DOCX_P1084 -->
Dashboard is aimed to display statistic data on unattended TV. There will be no user interaction during displaying.
<!-- DOCX_P1085 -->
Data need to be update automatically when there is changed because there will be no user interaction.
<!-- DOCX_P1086 -->
Dashboard system with 3 main display modes:
<!-- DOCX_P1087 -->
Default Dashboard mode: Statistic Data + Daily production data + Staff Happy Birthday, Notice and event picture.
<!-- DOCX_P1088 -->
Full Page Banner mode: Display a 16:9 ratio banner on certain day (HSE day, Independence Day …..)
<!-- DOCX_P1089 -->
Full Page web view: Display a specific webpage
<!-- DOCX_P1090 -->
Admin user can centrally switch display mode for all Dashboard TV at once.
<!-- DOCX_P1091 -->
Has function to manage Yearly production target.
<!-- DOCX_P1092 -->
Has function to manage daily production rate.
<!-- DOCX_P1093 -->
Has function for HSE staff to input statistic data: Medical Treatment Case, First Aid Cases, Fire / Explosion, Near-miss, and especially Man-day without LTI.
<!-- DOCX_P1094 -->
Dashboard automatically displays daily production rate, Year To Date archivement, Yearly target, and draw chart of production rate of last 10 days.
<!-- DOCX_P1095 -->
Dashboard has function to manage Pictures slide show.
<!-- DOCX_P1096 -->
Dashboard will display data, chart for both CNV and TGT field.
<!-- DOCX_P1097 -->
### Data Migration
<!-- DOCX_P1098 -->
Must migrate all data from Dashboard module of existing e-Office system.
<!-- DOCX_P1099 -->
## ICT Management of Change
<!-- DOCX_P1100 -->
### Workflow
<!-- DOCX_P1101 -->
IT engineers (originator) prepare SoW, plan, risk assessment, fill in form and submit.
<!-- DOCX_P1102 -->
Approval: Originator -> ICT Administrator -> Administration Manager
<!-- DOCX_P1103 -->
If approved, Originator process the work, update Complete status when done.
<!-- DOCX_P1104 -->
If the Change Request is Temporary, Originator needs to update status to Rolled Back when done.
<!-- DOCX_P1105 -->
### General Requirements
<!-- DOCX_P1106 -->
Remind via email when a Change Request exceed approval time, processing time, roll back time.
<!-- DOCX_P1107 -->
Email notification for each event of approval workflow.
<!-- DOCX_P1108 -->
Change request list can be filter by PIC, System
<!-- DOCX_P1109 -->
Allow multi-level comment to be posted to each of Change Request. Comment are notified via email.
<!-- DOCX_P1110 -->
Allow multiple upload file to the Change Request, and comment.
<!-- DOCX_P1111 -->
Report:
<!-- DOCX_P1112 -->
Report by PIC
<!-- DOCX_P1113 -->
Report by system
<!-- DOCX_P1114 -->
Report by date range
<!-- DOCX_P1115 -->
## ICT Request
<!-- DOCX_P1116 -->
### New User Request
<!-- DOCX_P1117 -->
Department’s secretary or any PIC fill form requesting for new user and submit.
<!-- DOCX_P1118 -->
Approval workflow: Originator -> Deputy Line Manager -> Line Manager -> HR Manager.
<!-- DOCX_P1119 -->
After HR Manager approved, the form is sent to ICT teams for processing. Each PIC will process assigned task, input information into the case.
<!-- DOCX_P1120 -->
When the Request is completely fulfilled, information will be emailed to related Person for reference or other work.
<!-- DOCX_P1121 -->
Report:
<!-- DOCX_P1122 -->
Report by Department
<!-- DOCX_P1123 -->
Report by Company
<!-- DOCX_P1124 -->
Report by date range.
<!-- DOCX_P1125 -->
### Hardware Request / Software Request / Service Request
<!-- DOCX_P1126 -->
Staff fill in ICT request form with certain request Categories (Hardware / Software / Service).
<!-- DOCX_P1127 -->
For each request category, there will be predefined request sub-type.
<!-- DOCX_P1128 -->
Approval workflow: Originator -> Supervisor -> Deputy Line Manager -> Line Manager -> ICT Administrator.
<!-- DOCX_P1129 -->
ICT Administrator will assign PIC for supporting the request.
<!-- DOCX_P1130 -->
PIC need to update status of the request when done.
<!-- DOCX_P1131 -->
Reporting:
<!-- DOCX_P1132 -->
Report request by categories and sub-type
<!-- DOCX_P1133 -->
Report by certain departments, staff
<!-- DOCX_P1134 -->
Report and filter dynamically.
