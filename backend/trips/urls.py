from django.urls import path
from .views import TripDetailView, TripListView

urlpatterns = [
    path('', TripListView.as_view(), name='trip-list'),
    path('<uuid:trip_id>/', TripDetailView.as_view(), name='trip-detail'),
]
