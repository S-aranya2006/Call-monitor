from django.urls import path
from . import views

urlpatterns = [
    path('api/login/', views.login_api, name='login_api'),
    path('api/monitorings/', views.create_monitoring, name='create_monitoring'),
    path('api/monitorings/<int:entry_id>/', views.update_monitoring, name='update_monitoring'),
    path('api/settings/', views.sync_settings, name='sync_settings'),
]
