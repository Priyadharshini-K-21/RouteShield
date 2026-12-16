from django.contrib import admin
from django.urls import include, path
from routing.views import GeocodeSearchView
from trips.views import HealthCheckView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('api/health/', HealthCheckView.as_view(), name='health-check'),
    path('api/geocode/search/', GeocodeSearchView.as_view(), name='geocode-search'),
    path('api/routes/', include('routing.urls')),
    path('api/weather/', include('weather.urls')),
    path('api/trips/', include('trips.urls')),
]
