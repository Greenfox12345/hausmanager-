import { useState, useEffect } from "react";
import { useUserAuth } from "@/contexts/UserAuthContext";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Loader2, Upload, X, User } from "lucide-react";
import { useRef } from "react";
import { ImageCropEditor } from "@/components/ImageCropEditor";
import { useTranslation } from "react-i18next";

interface UserProfileDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UserProfileDialog({ open, onOpenChange }: UserProfileDialogProps) {
  const { t } = useTranslation(["common"]);
  const utils = trpc.useUtils();
  
  const auth = useUserAuth();
  const profile = auth.profile;
  const isLoading = auth.profileLoading;
  const identity = { userId: auth.user?.id ?? null, generation: auth.generation };
  const fileIdentity = useRef(identity);
  const [betaPending, setBetaPending] = useState(false);
  const betaMutation = trpc.userProfile.setBetaEnabled.useMutation();
  const begin = () => {
    if (!auth.profileReady || !auth.isIdentityCurrent(identity)) return false;
    return true;
  };
  const invalidatePhoto = () => {
    utils.userProfile.getProfile.invalidate();
    utils.userAuth.getCurrentUser.invalidate();
    utils.household.getHouseholdMembers.invalidate();
  };
  const handleBetaChange = async (betaEnabled: boolean) => {
    if (!begin() || betaPending || profile?.betaAvailable !== true) return;
    const snapshot = identity;
    auth.revokeBeta(); // both directions blocked until fresh server proof; OFF is immediate
    setBetaPending(true);
    try {
      const result = await betaMutation.mutateAsync({ betaEnabled });
      if (result.betaEnabled !== betaEnabled || result.userId !== snapshot.userId || !auth.confirmBetaChange(result.userId, snapshot.generation)) return;
      toast.success(t("common:profile.betaUpdated"));
    } catch {
      if (auth.isIdentityCurrent(snapshot)) toast.error(t("common:profile.betaUpdateError"));
      // No optimistic rollback to the old true cache on failed OFF.
    } finally {
      if (auth.isIdentityCurrent(snapshot)) setBetaPending(false);
    }
  };

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileImagePreview, setProfileImagePreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [cropEditorOpen, setCropEditorOpen] = useState(false);
  const [selectedImageForCrop, setSelectedImageForCrop] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const updateProfileMutation = trpc.userProfile.updateProfile.useMutation();
  const uploadProfileImageMutation = trpc.userProfile.uploadProfileImage.useMutation();
  const deleteProfileImageMutation = trpc.userProfile.deleteProfileImage.useMutation();
  const changePasswordMutation = trpc.userProfile.changePassword.useMutation();

  const readerRef = useRef<FileReader | null>(null);
  useEffect(() => {
    setName(profile?.name || ""); setEmail(profile?.email || "");
  }, [profile?.id, profile?.name, profile?.email, auth.generation]);
  useEffect(() => {
    setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
    setProfileImagePreview(null); setSelectedImageForCrop(null); setCropEditorOpen(false);
    setIsUploading(false); setBetaPending(false);
    return () => { readerRef.current?.abort(); };
  }, [auth.user?.id, auth.generation]);

  const resetProfileForm = () => {
    if (profile) {
      setName(profile.name || "");
      setEmail(profile.email || "");
    }
  };

  const resetPasswordForm = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !begin()) return;
    fileIdentity.current = identity;

    // Validate file type
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Bitte wählen Sie eine Bilddatei aus");
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Bild darf maximal 5MB groß sein");
      return;
    }

    // Read image and open crop editor
    readerRef.current?.abort();
    const reader = new FileReader();
    readerRef.current = reader;
    const fileSnapshot = identity;
    reader.onload = (event) => {
      if (!auth.isIdentityCurrent(fileSnapshot)) return;
      const imageDataUrl = event.target?.result as string;
      setSelectedImageForCrop(imageDataUrl);
      setCropEditorOpen(true);
    };
    reader.readAsDataURL(file);

    // Reset file input
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const cropSnapshot = fileIdentity.current;
  const handleCropComplete = (croppedImageDataUrl: string) => {
    if (!auth.isIdentityCurrent(cropSnapshot)) return;
    setProfileImagePreview(croppedImageDataUrl);
    setCropEditorOpen(false);
    setSelectedImageForCrop(null);
  };

  const handleUploadImage = async () => {
    if (!profileImagePreview || !begin() || !auth.isIdentityCurrent(fileIdentity.current)) return;
    const snapshot = identity;
    setIsUploading(true);
    try {
      await uploadProfileImageMutation.mutateAsync({ imageData: profileImagePreview, mimeType: "image/jpeg" });
      if (!auth.isIdentityCurrent(snapshot)) return;
      toast.success(t("common:profile.imageUploaded")); invalidatePhoto(); setProfileImagePreview(null);
    } catch {
      if (auth.isIdentityCurrent(snapshot)) toast.error(t("common:profile.imageUploadError"));
    } finally { if (auth.isIdentityCurrent(snapshot)) setIsUploading(false); }
  };
  const handleDeleteImage = async () => {
    if (!begin() || !confirm(t("common:profile.confirmDeleteImage"))) return;
    const snapshot = identity;
    try {
      await deleteProfileImageMutation.mutateAsync();
      if (!auth.isIdentityCurrent(snapshot)) return;
      toast.success(t("common:profile.imageDeleted")); invalidatePhoto();
    } catch { if (auth.isIdentityCurrent(snapshot)) toast.error(t("common:profile.imageDeleteError")); }
  };

  const handleUpdateProfile = async () => {
    if (!begin()) return;
    if (!name.trim()) {
      toast.error(t("common:profile.nameRequired", "Name darf nicht leer sein"));
      return;
    }

    if (!email.trim()) {
      toast.error(t("common:profile.emailRequired", "E-Mail darf nicht leer sein"));
      return;
    }

    // Email validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      toast.error(t("common:profile.emailInvalid", "Bitte geben Sie eine gültige E-Mail-Adresse ein"));
      return;
    }

    const snapshot = identity;
    try {
      await updateProfileMutation.mutateAsync({ name: name.trim(), email: email.trim() });
      if (!auth.isIdentityCurrent(snapshot)) return;
      toast.success(t("common:profile.updated"));
      utils.userProfile.getProfile.invalidate(); utils.userAuth.getCurrentUser.invalidate(); resetProfileForm();
    } catch { if (auth.isIdentityCurrent(snapshot)) toast.error(t("common:profile.updateError")); }
  };

  const handleChangePassword = async () => {
    if (!begin()) return;
    if (!currentPassword) {
      toast.error(t("common:profile.currentPasswordRequired", "Bitte geben Sie Ihr aktuelles Passwort ein"));
      return;
    }

    if (!newPassword) {
      toast.error(t("common:profile.newPasswordRequired", "Bitte geben Sie ein neues Passwort ein"));
      return;
    }

    if (newPassword.length < 8) {
      toast.error(t("common:profile.passwordTooShort", "Passwort muss mindestens 8 Zeichen lang sein"));
      return;
    }

    if (newPassword !== confirmPassword) {
      toast.error(t("common:profile.passwordMismatch", "Passwörter stimmen nicht überein"));
      return;
    }

    const snapshot = identity;
    try {
      await changePasswordMutation.mutateAsync({ currentPassword, newPassword });
      if (!auth.isIdentityCurrent(snapshot)) return;
      toast.success(t("common:profile.passwordChanged")); resetPasswordForm();
    } catch { if (auth.isIdentityCurrent(snapshot)) toast.error(t("common:profile.passwordChangeError")); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("common:profile.title", "Profil bearbeiten")}</DialogTitle>
          <DialogDescription>
            {t("common:profile.description", "Ändern Sie Ihre persönlichen Informationen oder Ihr Passwort.")}
          </DialogDescription>
        </DialogHeader>

        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
          </div>
        ) : (
          <Tabs key={`${auth.user?.id}:${auth.generation}`} defaultValue="general" className="w-full">
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="general">{t("common:profile.tabGeneral", "Allgemein")}</TabsTrigger>
              <TabsTrigger value="password">{t("common:profile.tabPassword", "Passwort ändern")}</TabsTrigger>
            </TabsList>

            <TabsContent value="general" className="space-y-4 mt-4">
              <div className="rounded-lg border p-3 space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="personal-beta">{t("common:profile.betaSettings")}</Label>
                  <Switch id="personal-beta" checked={auth.personalBetaEnabled}
                    disabled={!auth.profileReady || profile?.betaAvailable !== true || betaPending}
                    onCheckedChange={handleBetaChange} />
                </div>
                <p className="text-sm text-muted-foreground">{t("common:profile.betaDescription")}</p>
                {profile?.betaAvailable === false && <p role="status" className="text-sm text-destructive">{t("common:profile.betaUpdateError")}</p>}
              </div>
              {/* Profile Image Section */}
              <div className="space-y-2">
                <Label>{t("common:profile.profileImage", "Profilbild")}</Label>
                <div className="flex items-center gap-4">
                  {/* Current or Preview Image */}
                  <div className="h-20 w-20 rounded-full bg-gray-200 flex items-center justify-center overflow-hidden">
                    {profileImagePreview ? (
                      <img src={profileImagePreview} alt={t("common:labels.preview", "Vorschau")} className="h-full w-full object-cover" />
                    ) : profile?.profileImageUrl ? (
                      <img src={profile.profileImageUrl} alt={t("common:profile.profileImage", "Profilbild")} className="h-full w-full object-cover" />
                    ) : (
                      <User className="h-10 w-10 text-gray-400" />
                    )}
                  </div>

                  <div className="flex-1 space-y-2">
                    {profileImagePreview ? (
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          onClick={handleUploadImage}
                          disabled={isUploading || !auth.profileReady}
                        >
                          {isUploading ? (
                            <>
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                              {t("common:profile.uploading", "Hochladen...")}
                            </>
                          ) : (
                            <>
                              <Upload className="mr-2 h-4 w-4" />
                              {t("common:profile.upload", "Hochladen")}
                            </>
                          )}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setProfileImagePreview(null)}
                          disabled={isUploading || !auth.profileReady}
                        >
                          <X className="mr-2 h-4 w-4" />
                          {t("common:actions.cancel")}
                        </Button>
                      </div>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          ref={fileInputRef}
                          type="file"
                          accept="image/*"
                          onChange={handleImageSelect}
                          className="hidden"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Upload className="mr-2 h-4 w-4" />
                          {profile?.profileImageUrl ? t("common:profile.changeImage", "Bild ändern") : t("common:profile.uploadImage", "Bild hochladen")}
                        </Button>
                        {profile?.profileImageUrl && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={handleDeleteImage}
                            disabled={deleteProfileImageMutation.isPending}
                          >
                            {deleteProfileImageMutation.isPending ? (
                              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            ) : (
                              <X className="mr-2 h-4 w-4" />
                            )}
                            {t("common:actions.remove", "Entfernen")}
                          </Button>
                        )}
                      </div>
                    )}
                    <p className="text-xs text-gray-500">{t("common:profile.imageHint", "JPEG, PNG oder WebP, max. 5MB")}</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="name">{t("common:labels.name", "Name")}</Label>
                <Input
                  id="name"
                  placeholder={t("common:profile.namePlaceholder", "Ihr Name")}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">{t("common:labels.email", "E-Mail")}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t("common:profile.emailPlaceholder", "ihre.email@beispiel.de")}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  onClick={handleUpdateProfile}
                  disabled={updateProfileMutation.isPending || !auth.profileReady}
                  className="flex-1"
                >
                  {updateProfileMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t("common:actions.saving", "Speichere...")}
                    </>
                  ) : (
                    t("common:actions.save", "Speichern")
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={resetProfileForm}
                  disabled={updateProfileMutation.isPending || !auth.profileReady}
                >
                  {t("common:actions.reset", "Zurücksetzen")}
                </Button>
              </div>
            </TabsContent>

            <TabsContent value="password" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="currentPassword">{t("common:profile.currentPassword", "Aktuelles Passwort")}</Label>
                <Input
                  id="currentPassword"
                  type="password"
                  placeholder="••••••••"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newPassword">{t("common:profile.newPassword", "Neues Passwort")}</Label>
                <Input
                  id="newPassword"
                  type="password"
                  placeholder="••••••••"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <p className="text-xs text-gray-500">{t("common:profile.passwordMinLength", "Mindestens 8 Zeichen")}</p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="confirmPassword">{t("common:profile.confirmPassword", "Passwort bestätigen")}</Label>
                <Input
                  id="confirmPassword"
                  type="password"
                  placeholder="••••••••"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>

              <div className="flex gap-2 pt-2">
                <Button
                  onClick={handleChangePassword}
                  disabled={changePasswordMutation.isPending || !auth.profileReady}
                  className="flex-1"
                >
                  {changePasswordMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      {t("common:profile.changingPassword", "Ändere...")}
                    </>
                  ) : (
                    t("common:profile.changePassword", "Passwort ändern")
                  )}
                </Button>
                <Button
                  variant="outline"
                  onClick={resetPasswordForm}
                  disabled={changePasswordMutation.isPending || !auth.profileReady}
                >
                  {t("common:actions.reset", "Zurücksetzen")}
                </Button>
              </div>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>

      {/* Image Crop Editor */}
      {selectedImageForCrop && (
        <ImageCropEditor
          open={cropEditorOpen}
          onOpenChange={setCropEditorOpen}
          imageSrc={selectedImageForCrop}
          onCropComplete={handleCropComplete}
          isProcessing={false}
        />
      )}
    </Dialog>
  );
}
