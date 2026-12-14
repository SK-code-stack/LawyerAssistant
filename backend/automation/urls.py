from django.urls import path
from automation.views import (
    ParseCommandView,
    ApproveJobView,
    JobStatusView,
    UploadJobMediaView,
    PublishJobView,
    PublishStatusView,
    HistoryListView,
    QuotaStatusView,
    OutroCardSettingsView,
    WatermarkSettingsView,
    MetaCredentialsSettingsView,
    SchedulePendingJobView,
    DeleteJobView,
    ProcessScheduledJobsView,
    VideoQualitySettingsView,
)

urlpatterns = [
    path('commands/parse/', ParseCommandView.as_view(), name='parse_command'),
    path('jobs/schedule-pending/', SchedulePendingJobView.as_view(), name='schedule_pending_job'),
    path('jobs/process-scheduled/', ProcessScheduledJobsView.as_view(), name='process_scheduled_jobs'),
    path('jobs/<str:job_identifier>/approve/', ApproveJobView.as_view(), name='approve_job'),
    path('jobs/<str:job_identifier>/status/', JobStatusView.as_view(), name='job_status'),
    path('jobs/<str:job_identifier>/media/', UploadJobMediaView.as_view(), name='upload_job_media'),
    path('jobs/<str:job_identifier>/publish/', PublishJobView.as_view(), name='publish_job'),
    path('jobs/<str:job_identifier>/publish-status/', PublishStatusView.as_view(), name='publish_status'),
    path('jobs/<str:job_identifier>/', DeleteJobView.as_view(), name='delete_job'),
    path('history/', HistoryListView.as_view(), name='history_list'),
    path('quota/', QuotaStatusView.as_view(), name='quota_status'),
    path('settings/outro-card/', OutroCardSettingsView.as_view(), name='outro_card_settings'),
    path('settings/watermark/', WatermarkSettingsView.as_view(), name='watermark_settings'),
    path('settings/meta/', MetaCredentialsSettingsView.as_view(), name='meta_credentials_settings'),
    path('settings/video-quality/', VideoQualitySettingsView.as_view(), name='video_quality_settings'),
]

