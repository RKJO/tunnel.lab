from rest_framework import viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission

from .models import Pose
from .serializers import PoseSerializer


class IsAuthorOrReadOnly(BasePermission):
    """Czytać może każdy, zmieniać tylko autor rekordu albo superuser."""

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or request.user.is_authenticated

    def has_object_permission(self, request, view, obj):
        if request.method in SAFE_METHODS:
            return True
        return obj.author_id == request.user.pk or request.user.is_superuser


class PoseViewSet(viewsets.ModelViewSet):
    serializer_class = PoseSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Pose.objects.select_related("author")
        # Instruktorzy pracują na wspólnej bibliotece i widzą się nawzajem.
        # Anonim (przyszła strona publiczna) widzi wyłącznie to, co wypuszczone.
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
