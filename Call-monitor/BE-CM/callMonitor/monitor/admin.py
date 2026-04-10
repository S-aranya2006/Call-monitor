from django.contrib import admin
from django.contrib.auth.models import User
from django.contrib.auth.admin import UserAdmin as BaseUserAdmin
from .models import MonitoringEntry , Agent , Supervisor , Manager, UserProfile

class UserProfileInline(admin.StackedInline):
    model = UserProfile
    can_delete = False
    verbose_name_plural = 'Profile'

class UserAdmin(BaseUserAdmin):
    inlines = (UserProfileInline,)

admin.site.unregister(User)
admin.site.register(User, UserAdmin)

@admin.register(MonitoringEntry)
class MonitoringEntryAdmin(admin.ModelAdmin):
    list_display = ('id','created','total_scorable','total_scored','quality_percent')
    readonly_fields = ('created',)

@admin.register(Agent)
class AgentAdmin(admin.ModelAdmin):
    list_display = ('id','real_name','login_id','pseudo_name','supervisor','manager','location','batch','process','date_of_joining','created_at')
    readonly_fields = ('created_at',)

@admin.register(Supervisor)
class SupervisorAdmin(admin.ModelAdmin):
    list_display = ('id','name','location','email','created_at')
    readonly_fields = ('created_at',)

@admin.register(Manager)
class ManagerAdmin(admin.ModelAdmin):
    list_display = ('id','name','location','email','created_at')
    readonly_fields = ('created_at',)