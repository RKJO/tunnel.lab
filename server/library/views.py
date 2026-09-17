from rest_framework import status, viewsets
from rest_framework.permissions import SAFE_METHODS, BasePermission
from rest_framework.response import Response

from .models import Clip, Formation, Pose
from .serializers import ClipSerializer, FormationSerializer, PoseSerializer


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
        qs = Pose.objects.all()
        # Instruktorzy pracują na wspólnej bibliotece i widzą się nawzajem.
        # Anonim (przyszła strona publiczna) widzi wyłącznie to, co wypuszczone.
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)

    def destroy(self, request, *args, **kwargs):
        pose = self.get_object()
        # ponytail: przegląd w Pythonie, O(n) po wszystkich torach.
        # Indeks po JSON dopiero, gdy torów będą setki.
        using = [
            clip.slug
            for clip in Clip.objects.all()
            if any(
                waypoint.get("poseId") == pose.slug
                for waypoint in clip.data.get("waypoints", [])
            )
        ]
        if using:
            return Response(
                {"detail": "Pose is used by clips.", "clips": using},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)


class ClipViewSet(viewsets.ModelViewSet):
    serializer_class = ClipSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Clip.objects.all()
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


class FormationViewSet(viewsets.ModelViewSet):
    serializer_class = FormationSerializer
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "slug"

    def get_queryset(self):
        qs = Formation.objects.all()
        return qs if self.request.user.is_authenticated else qs.filter(published=True)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)
