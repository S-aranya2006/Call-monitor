import urllib.request
from urllib.error import HTTPError
try:
    with urllib.request.urlopen('http://localhost:8000/api/settings/') as response:
        print(response.read().decode('utf-8'))
except HTTPError as e:
    print('Error:', e.code)
    print(e.read().decode('utf-8'))
