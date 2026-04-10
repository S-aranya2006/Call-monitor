import json
import logging
from django.http import JsonResponse
from django.conf import settings
from django.views.decorators.csrf import csrf_exempt

from .models import MonitoringEntry, Agent, Supervisor, Manager
from django.core.mail import EmailMultiAlternatives
import resend

logger = logging.getLogger(__name__)


def send_audit_email(entry):
    d = entry.data or {}
    agent_login = d.get('creLoginId')
    agent_name = d.get('crePseudoName')
    print(agent_name,"agent_name:")
    supervisor_name = d.get('supervisor')
    manager_name = d.get('manager')
    monitoring_person = d.get('monitoringPerson') or 'CallMonitor System'
    
    recipients = []
    
    if agent_login:
        agent = Agent.objects.filter(login_id=agent_login).first()
        if agent and agent.email:
            recipients.append(agent.email)
            
    if supervisor_name:
        supervisor = Supervisor.objects.filter(name=supervisor_name).first()
        if supervisor and supervisor.email:
            recipients.append(supervisor.email)

    if manager_name:
        manager = Manager.objects.filter(name=manager_name).first()
        if manager and manager.email:
            recipients.append(manager.email)        
            
    recipients = list(set([r for r in recipients if r]))

    if not recipients:
        logger.warning(
            "Audit email skipped: no recipients (agent_login=%s, supervisor_name=%s, manager_name=%s; "
            "check Agent/Supervisor/Manager records have matching login_id/name and email)",
            agent_login,  manager_name, supervisor_name
        )
        return False, []
        
    call_date = d.get('callDate', 'N/A')
    
    subject = f"Audit Form Completed: {agent_name} - {call_date}"
    
    param_scores_str = d.get('paramScoresStr', '')
    quality_percent = float(entry.quality_percent)
    
    if quality_percent >= 90:
        quote = '"Excellent work! Your dedication to quality is truly appreciated."'
    elif quality_percent >= 80:
        quote = '"Good job! Keep up the good work and strive for excellence."'
    elif quality_percent >= 70:
        quote = '"Fair performance. There\'s room for improvement to meet our quality standards."'
    else:
        quote = '"Needs improvement. Please review the feedback closely to enhance your performance."'
    
    client_name = d.get('clientName', 'N/A')
    client_phone = d.get('clientPhone', 'N/A')
    company_name = d.get('companyName', 'N/A')
    
    message = f"""
Hi {agent_name},    
An audit form has been saved. Here are the details:
I hope you are doing well.
Please find the quality evaluation feedback for your recent call review below.

CRE Name: {agent_name}
Manager: {manager_name or 'N/A'}
Supervisor: {supervisor_name or 'N/A'}
Call Date: {call_date}

--- Client Details ---
Client Name: {client_name}
Client Phone: {client_phone}
Company Name: {company_name}

--- Parameter Scores ---
{param_scores_str}

--- Overall Scores ---
Total Scored: {entry.total_scored} / {entry.total_scorable}
Quality Percentage: {entry.quality_percent}%
Fatal Error Committed: {d.get('fatalErrorCommitted', 0)}
Rude Status: {d.get('rude', 'NO')}
Observations: {d.get('observation', 'N/A')}

{quote}

Best Regards,
{monitoring_person}
"""
    try:
        from_email = getattr(settings, 'DEFAULT_FROM_EMAIL', 'Mediamaticstudio <onboarding@resend.dev>')
        
        # Create the email message
        # We use EmailMultiAlternatives for HTML content
        email = EmailMultiAlternatives(
            subject=subject,
            body=message.strip(),
            from_email=from_email,
            to=recipients,
            cc=[
                "michelle.h@mediamaticstudio.com",
                "srinath.a@mediamaticstudio.com"
            ],
            reply_to=["michelle.h@mediamaticstudio.com"],
        )
        
        # Attach HTML version
        html_content = f"<pre style='font-family: inherit;'>{message.strip()}</pre>"
        email.attach_alternative(html_content, "text/html")
        
        # Send the email using configured SMTP backend
        email.send(fail_silently=False)
        return True, recipients
        
    except Exception as e:
        logger.exception(
            "Audit email SMTP send failed to %s. Error: %s", 
            recipients, e
        )
        return False, recipients


def json_no_cache(data, status=200):
    resp = JsonResponse(data, status=status)
    resp['Access-Control-Allow-Origin'] = '*'
    resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    resp['Pragma'] = 'no-cache'
    resp['Expires'] = '0'
    return resp


@csrf_exempt
def create_monitoring(request):
    # Require POST
    # Handle preflight for dev: allow OPTIONS
    if request.method == 'OPTIONS':
        resp = JsonResponse({'detail': 'ok'}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        resp['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        resp['Pragma'] = 'no-cache'
        resp['Expires'] = '0'
        return resp

    # Simple token auth
    auth = request.META.get('HTTP_AUTHORIZATION', '')
    token = ''
    if auth.startswith('Token '):
        token = auth.split(' ', 1)[1].strip()

    expected = getattr(settings, 'MONITOR_API_TOKEN', None)
    if not expected or token != expected:
        return json_no_cache({'detail': 'Unauthorized'}, status=401)

    if request.method == 'GET':
        from django.db.models import Q
        
        monitorings = MonitoringEntry.objects.filter(is_active=True)
        
        # Get Filter Params
        start_date = request.GET.get('startDate')
        end_date = request.GET.get('endDate')
        sel_monitors = request.GET.get('monitors', '').split(',') if request.GET.get('monitors') else []
        sel_agents = request.GET.get('agents', '').split(',') if request.GET.get('agents') else []

        # 1. Filter by Monitor
        if sel_monitors:
            monitorings = monitorings.filter(data__monitoringPerson__in=sel_monitors)

        # 2. Filter by Agent
        if sel_agents:
            monitorings = monitorings.filter(data__creRealName__in=sel_agents)

        # 3. Filter by Monitoring Date (Handled with smart fallback for N/A or empty values)
        if start_date:
            monitorings = monitorings.filter(
                (Q(data__monitoringDate__gte=start_date) & Q(data__monitoringDate__startswith='20')) |
                (~Q(data__monitoringDate__startswith='20') & Q(created__date__gte=start_date))
            )
        if end_date:
            monitorings = monitorings.filter(
                (Q(data__monitoringDate__lte=end_date) & Q(data__monitoringDate__startswith='20')) |
                (~Q(data__monitoringDate__startswith='20') & Q(created__date__lte=end_date))
            )

        # Order by newest first for better performance on large datasets
        monitorings = monitorings.order_by('-created')

        results = []
        for idx, m in enumerate(monitorings):
            d = m.data if m.data else {}

            # Map DB field names -> frontend field names
            row = {
                'id': m.id,
                'srNo': idx + 1,
                # CRE details
                'creRealName':    d.get('creRealName') or d.get('creName', ''),
                'creLoginId':     d.get('creLoginId') or d.get('loginId', ''),
                'crePseudoName':  d.get('crePseudoName', ''),
                'supervisor':     d.get('supervisor', ''),
                'manager':        d.get('manager', ''),
                'location':       d.get('location', ''),
                'batch':          d.get('batch', ''),
                'process':        d.get('process', ''),
                # Tenure
                'dateOfJoining':  d.get('dateOfJoining', ''),
                'dateOfLive':     d.get('dateOfLive', ''),
                'tenureDays':     d.get('tenureDays', ''),
                'tenureMonths':   d.get('tenureMonths', ''),
                'tenureSlab':     d.get('tenureSlab', ''),
                # Call details
                'monitoringPerson': d.get('monitoringPerson', ''),
                'monitoringDate':   d.get('monitoringDate', ''),
                'clientPhone':      d.get('clientPhone', ''),
                'clientName':       d.get('clientName', ''),
                'companyName':      d.get('companyName', ''),
                'callDate':         d.get('callDate', ''),
                'durationMinute':   d.get('durationMinute', ''),
                'durationSecond':   d.get('durationSecond', ''),
                'observation':      d.get('observation', ''),
                'week':             d.get('week', ''),
                'projectType':      d.get('projectType', ''),
                'serviceType':      d.get('serviceType', ''),
                'observation':      d.get('observation', ''),
                # Scoring
                'rude':                  d.get('rude', 'NO'),
                'fatalErrorCommitted':   d.get('fatalErrorCommitted', 0),
                'parameterSelections':   d.get('parameterSelections') or d.get('parameters', {}),
                # Totals
                'totalScorable':    d.get('totalScorable', m.total_scorable),
                'totalScored':      d.get('totalScored', m.total_scored),
                'qualityPercent':   str(d.get('qualityPercent', m.quality_percent)),
                'feOrNonFe':        d.get('feOrNonFe', ''),
                'created':          m.created.isoformat() if m.created else '',
            }
            results.append(row)
        resp = JsonResponse({'monitorings': results}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        return resp

    if request.method != 'POST':
        return json_no_cache({'detail': 'Method not allowed'}, status=405)



    try:
        payload = json.loads(request.body.decode('utf-8'))
    except Exception:
        return json_no_cache({'detail': 'Invalid JSON'}, status=400)

    data = payload.get('data') or payload
    total_scorable = payload.get('total_scorable', 0)
    total_scored = payload.get('total_scored', 0)
    quality_percent = payload.get('quality_percent', 0)

    entry = MonitoringEntry.objects.create(
        data=data,
        total_scorable=total_scorable,
        total_scored=total_scored,
        quality_percent=quality_percent,
    )

    # Attempt to send notification email
    email_sent, _ = send_audit_email(entry)

    resp = JsonResponse({'id': entry.id, 'detail': 'Saved', 'email_sent': email_sent}, status=201)
    resp['Access-Control-Allow-Origin'] = '*'
    return resp

@csrf_exempt
def update_monitoring(request, entry_id):
    """PATCH /api/monitorings/<id>/ — update an existing monitoring entry."""
    if request.method == 'OPTIONS':
        resp = JsonResponse({'detail': 'ok'}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        resp['Access-Control-Allow-Methods'] = 'PATCH, OPTIONS'
        return resp

    # Auth
    auth = request.META.get('HTTP_AUTHORIZATION', '')
    token = auth.split(' ', 1)[1].strip() if auth.startswith('Token ') else ''
    expected = getattr(settings, 'MONITOR_API_TOKEN', None)
    if not expected or token != expected:
        return json_no_cache({'detail': 'Unauthorized'}, status=401)

    if request.method != 'PATCH':
        return json_no_cache({'detail': 'Method not allowed'}, status=405)

    try:
        entry = MonitoringEntry.objects.get(id=entry_id)
    except MonitoringEntry.DoesNotExist:
        return json_no_cache({'detail': 'Not found'}, status=404)

    try:
        payload = json.loads(request.body.decode('utf-8'))
    except Exception:
        return json_no_cache({'detail': 'Invalid JSON'}, status=400)

    # Only update fields that are explicitly provided in the payload
    if 'data' in payload:
        entry.data = payload['data']
    if 'total_scorable' in payload:
        entry.total_scorable = payload['total_scorable']
    if 'total_scored' in payload:
        entry.total_scored = payload['total_scored']
    if 'quality_percent' in payload:
        entry.quality_percent = payload['quality_percent']
    if 'is_active' in payload:
        entry.is_active = payload['is_active']
    entry.save()

    # Only send email if we aren't just 'soft deleting' via is_active=False
    email_sent = False
    if payload.get('is_active', True):
        email_sent, _ = send_audit_email(entry)

    resp = JsonResponse({'id': entry.id, 'detail': 'Updated', 'email_sent': email_sent}, status=200)
    resp['Access-Control-Allow-Origin'] = '*'
    return resp


@csrf_exempt
def sync_settings(request):
    if request.method == 'OPTIONS':
        resp = JsonResponse({'detail': 'ok'}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        resp['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
        return resp

    if request.method == 'GET':
        agents = []
        for a in Agent.objects.all():
            agents.append({
                'id': a.id,
                'realName': a.real_name,
                'loginId': a.login_id,
                'pseudoName': a.pseudo_name,
                'supervisor': a.supervisor.name if a.supervisor else '',
                'manager': a.manager.name if a.manager else '',
                'location': a.location,
                'batch': a.batch,
                'process': a.process,
                'dateOfJoining': a.date_of_joining.strftime('%Y-%m-%d') if a.date_of_joining else '',
                'dateOfLive': a.date_of_live.strftime('%Y-%m-%d') if a.date_of_live else '',
                'email': a.email,
            })
            
        supervisors = []
        for s in Supervisor.objects.all():
            supervisors.append({
                'id': s.id,
                'name': s.name,
                'location': s.location,
                'email': s.email,
            })
            
        managers = []
        for m in Manager.objects.all():
            managers.append({
                'id': m.id,
                'name': m.name,
                'location': m.location,
                'email': m.email,
            })
            
        resp = JsonResponse({'agents': agents, 'supervisors': supervisors, 'managers': managers}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        resp['Pragma'] = 'no-cache'
        resp['Expires'] = '0'
        return resp

    if request.method == 'POST':
        try:
            payload = json.loads(request.body.decode('utf-8'))
        except Exception:
            return json_no_cache({'detail': 'Invalid JSON'}, status=400)
            
        # Parse items
        sups_data = payload.get('supervisors', [])
        mans_data = payload.get('managers', [])
        agts_data = payload.get('agents', [])

        sups_ids = []
        for s_data in sups_data:
            sid = s_data.get('id')
            if sid:
                try:
                    sup = Supervisor.objects.get(id=sid)
                    sup.name = s_data.get('name')
                    sup.location = s_data.get('location')
                    sup.email = s_data.get('email')
                    sup.save()
                    sups_ids.append(sup.id)
                except Supervisor.DoesNotExist:
                    pass
            else:
                sup = Supervisor.objects.create(
                    name=s_data.get('name'),
                    location=s_data.get('location'),
                    email=s_data.get('email')
                )
                sups_ids.append(sup.id)
        
        Supervisor.objects.exclude(id__in=sups_ids).delete()
        
        mans_ids = []
        for m_data in mans_data:
            mid = m_data.get('id')
            if mid:
                try:
                    man = Manager.objects.get(id=mid)
                    man.name = m_data.get('name')
                    man.location = m_data.get('location')
                    man.email = m_data.get('email')
                    man.save()
                    mans_ids.append(man.id)
                except Manager.DoesNotExist:
                    pass
            else:
                man = Manager.objects.create(
                    name=m_data.get('name'),
                    location=m_data.get('location'),
                    email=m_data.get('email')
                )
                mans_ids.append(man.id)

        Manager.objects.exclude(id__in=mans_ids).delete()
        
        agts_ids = []
        for a_data in agts_data:
            aid = a_data.get('id')
            sup_name = a_data.get('supervisor')
            man_name = a_data.get('manager')
            
            sup_obj = Supervisor.objects.filter(name=sup_name).first() if sup_name else None
            man_obj = Manager.objects.filter(name=man_name).first() if man_name else None
            
            doj = a_data.get('dateOfJoining')
            if not doj:
                doj = None
            dol = a_data.get('dateOfLive')    

            if aid:
                try:
                    agt = Agent.objects.get(id=aid)
                    agt.real_name = a_data.get('realName')
                    agt.login_id = a_data.get('loginId')
                    agt.pseudo_name = a_data.get('pseudoName')
                    agt.supervisor = sup_obj
                    agt.manager = man_obj
                    agt.location = a_data.get('location')
                    agt.batch = a_data.get('batch')
                    agt.process = a_data.get('process')
                    agt.date_of_joining = doj
                    agt.date_of_live = dol
                    agt.email = a_data.get('email')
                    agt.save()
                    agts_ids.append(agt.id)
                except Agent.DoesNotExist:
                    pass
            else:
                agt = Agent.objects.create(
                    real_name=a_data.get('realName'),
                    login_id=a_data.get('loginId'),
                    pseudo_name=a_data.get('pseudoName'),
                    supervisor=sup_obj,
                    manager=man_obj,
                    location=a_data.get('location'),
                    batch=a_data.get('batch'),
                    process=a_data.get('process'),
                    date_of_joining=doj,
                    date_of_live=dol,
                    email=a_data.get('email')
                )
                agts_ids.append(agt.id)
        
        Agent.objects.exclude(id__in=agts_ids).delete()

        resp = JsonResponse({'detail': 'Sync successful'}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        resp['Pragma'] = 'no-cache'
        resp['Expires'] = '0'
        return resp

@csrf_exempt
def login_api(request):
    if request.method == 'OPTIONS':
        resp = JsonResponse({'detail': 'ok'}, status=200)
        resp['Access-Control-Allow-Origin'] = '*'
        resp['Access-Control-Allow-Headers'] = 'Authorization, Content-Type'
        resp['Access-Control-Allow-Methods'] = 'POST, OPTIONS'
        resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        resp['Pragma'] = 'no-cache'
        resp['Expires'] = '0'
        return resp
        
    if request.method == 'POST':
        try:
            payload = json.loads(request.body.decode('utf-8'))
            username = payload.get('username')
            password = payload.get('password')
            
            from django.contrib.auth import authenticate
            user = authenticate(username=username, password=password)
            if user is not None:
                role = 'admin' if user.is_superuser else 'monitor'
                
                user_location = ''
                if hasattr(user, 'profile') and user.profile.location:
                    user_location = user.profile.location

                resp = JsonResponse({
                    'detail': 'Login successful', 
                    'user': {
                        'id': user.id, 
                        'username': user.username, 
                        'displayName': user.first_name or user.username,
                        'location': user_location,
                        'role': role
                    },
                    'token': getattr(settings, 'MONITOR_API_TOKEN', 'CHANGE_ME_TO_A_SECRET_TOKEN')
                }, status=200)
            else:
                return json_no_cache({'detail': 'Invalid credentials'}, status=401)
            resp['Access-Control-Allow-Origin'] = '*'
            resp['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
            resp['Pragma'] = 'no-cache'
            resp['Expires'] = '0'
            return resp
        except Exception:
            return json_no_cache({'detail': 'Invalid data'}, status=400)
