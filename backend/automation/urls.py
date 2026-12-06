from django.urls import path
from automation.views import (
    ParseCommandView,
    ApproveJobView,
    JobStatusView,
    PublishJobView,
    HistoryListView,
    QuotaStatusView,
    OutroCardSettingsView,
    MetaCredentialsSettingsView,
    SchedulePendingJobView,
    VideoQualitySettingsView,
)

urlpatterns = [
    path('commands/parse/', ParseCommandView.as_view(), name='parse_command'),
    path('jobs/schedule-pending/', SchedulePendingJobView.as_view(), name='schedule_pending_job'),
    path('jobs/<str:job_identifier>/approve/', ApproveJobView.as_view(), name='approve_job'),
    path('jobs/<str:job_identifier>/status/', JobStatusView.as_view(), name='job_status'),
    path('jobs/<str:job_identifier>/publish/', PublishJobView.as_view(), name='publish_job'),
    path('history/', HistoryListView.as_view(), name='history_list'),
    path('quota/', QuotaStatusView.as_view(), name='quota_status'),
    path('settings/outro-card/', OutroCardSettingsView.as_view(), name='outro_card_settings'),
    path('settings/meta/', MetaCredentialsSettingsView.as_view(), name='meta_credentials_settings'),
    path('settings/video-quality/', VideoQualitySettingsView.as_view(), name='video_quality_settings'),
]

