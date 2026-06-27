'use client';

import { useState, useEffect } from 'react';
import Card from '@/app/shared/components/Card';
import Button from '@/app/shared/components/Button';
import Input from '@/app/shared/components/Input';
import PageHeader from '@/app/shared/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';

export default function SettingsPage() {
  const { user, profile, loading } = useAuth();
  const [brandName, setBrandName] = useState('');
  const [brandWebsite, setBrandWebsite] = useState('');
  const [brandImageUrl, setBrandImageUrl] = useState('');
  const [brandImageFile, setBrandImageFile] = useState<File | null>(null);
  const [isUploadingImage, setIsUploadingImage] = useState(false);
  const [showImageUpload, setShowImageUpload] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // 초기 데이터 로드
  useEffect(() => {
    if (profile) {
      setBrandName(profile.brand_name || '');
      setBrandWebsite(profile.brand_website || '');
      setBrandImageUrl(profile.brand_image_url || '');
      setShowImageUpload(!profile.brand_image_url); // 이미지가 없으면 업로드 UI 표시
    }
  }, [profile]);

  // 이미지 파일 선택 핸들러
  const handleImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith('image/')) {
        setMessage({ type: 'error', text: 'Please select an image file' });
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        setMessage({ type: 'error', text: 'Image size must be less than 5MB' });
        return;
      }
      setBrandImageFile(file);
    }
  };

  const handleSaveBrand = async () => {
    if (!brandName.trim()) {
      setMessage({ type: 'error', text: 'Brand name is required' });
      return;
    }

    setIsSaving(true);
    setMessage(null);

    try {
      let finalImageUrl: string | null = brandImageUrl || null;

      // 이미지 파일이 있으면 먼저 업로드
      if (brandImageFile) {
        setIsUploadingImage(true);
        const formData = new FormData();
        formData.append('file', brandImageFile);

        const uploadResponse = await fetch('/api/studio/settings/upload-image', {
          method: 'POST',
          body: formData,
        });

        const uploadData = await uploadResponse.json();

        if (!uploadResponse.ok) {
          throw new Error(uploadData.error || 'Failed to upload image');
        }

        finalImageUrl = uploadData.url;
        setIsUploadingImage(false);
      }

      // 브랜드 정보 업데이트
      const response = await fetch('/api/studio/settings/brand', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brand_name: brandName.trim(),
          brand_website: brandWebsite.trim() || null,
          brand_image_url: finalImageUrl || null,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to update brand');
      }

      setMessage({ type: 'success', text: 'Brand information updated successfully' });
      setBrandImageFile(null);
      setShowImageUpload(false);
      // 프로필 새로고침
      window.location.reload();
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Failed to update brand' });
      setIsUploadingImage(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (!currentPassword || !newPassword || !confirmPassword) {
      setMessage({ type: 'error', text: 'All password fields are required' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setMessage({ type: 'error', text: 'New passwords do not match' });
      return;
    }

    if (newPassword.length < 6) {
      setMessage({ type: 'error', text: 'New password must be at least 6 characters' });
      return;
    }

    setIsChangingPassword(true);
    setMessage(null);

    try {
      const response = await fetch('/api/studio/settings/password', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Failed to change password');
      }

      setMessage({ type: 'success', text: 'Password changed successfully' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message || 'Failed to change password' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  return (
    <div className="p-8 max-w-[800px] mx-auto animate-fade-in">
          <PageHeader
            title="Settings"
            description="Manage your brand information and account settings"
          />

          {message && (
            <div
              className={`mb-6 p-4 rounded-lg ${
                message.type === 'success'
                  ? 'bg-green-50 text-green-800 border border-green-200'
                  : 'bg-red-50 text-red-800 border border-red-200'
              }`}
            >
              {message.text}
            </div>
          )}

          <div className="space-y-6">
            {/* Brand Information */}
            <Card className="animate-slide-in">
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Brand Information</h2>
                <div className="space-y-4">
                  {loading ? (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Brand Name *
                        </label>
                        <div className="h-10 bg-slate-200 rounded-lg animate-pulse"></div>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Brand Website
                        </label>
                        <div className="h-10 bg-slate-200 rounded-lg animate-pulse"></div>
                      </div>
                    </>
                  ) : (
                    <>
                      <Input
                        label="Brand Name *"
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        placeholder="Enter your brand name"
                      />
                      <Input
                        label="Brand Website"
                        value={brandWebsite}
                        onChange={(e) => setBrandWebsite(e.target.value)}
                        placeholder="https://example.com"
                      />
                    </>
                  )}
                  
                  {/* 브랜드 이미지 */}
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Brand Image
                    </label>
                    {brandImageUrl && !showImageUpload ? (
                      // 이미지가 있는 경우: 이미지 표시 + 변경 버튼
                      <div className="space-y-3">
                        <div className="flex items-start gap-4">
                          <img
                            src={brandImageUrl}
                            alt="Brand image"
                            className="w-32 h-32 object-cover rounded-lg border border-gray-200"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                          <div className="flex-1">
                            <Button
                              variant="ghost"
                              onClick={() => {
                                setShowImageUpload(true);
                                setBrandImageFile(null);
                              }}
                              className="text-sm"
                            >
                              Change Image
                            </Button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      // 이미지가 없거나 변경 중인 경우: 업로드 UI
                      <div className="space-y-3">
                        <div className="flex items-center gap-3">
                          <label className="flex-1 cursor-pointer">
                            <input
                              type="file"
                              accept="image/*"
                              onChange={handleImageFileChange}
                              className="hidden"
                            />
                            <div className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors text-sm text-slate-700 text-center">
                              {brandImageFile ? 'Change Image' : 'Upload Image'}
                            </div>
                          </label>
                          {brandImageFile && (
                            <button
                              onClick={() => {
                                setBrandImageFile(null);
                              }}
                              className="px-3 py-2 text-sm text-red-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              Cancel
                            </button>
                          )}
                          {brandImageUrl && showImageUpload && (
                            <button
                              onClick={() => {
                                setShowImageUpload(false);
                                setBrandImageFile(null);
                              }}
                              className="px-3 py-2 text-sm text-slate-600 hover:text-slate-700 hover:bg-gray-50 rounded-lg transition-colors"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                        
                        {/* 파일 미리보기 */}
                        {brandImageFile && (
                          <div className="mt-2">
                            <p className="text-xs text-slate-500 mb-2">Preview:</p>
                            <img
                              src={URL.createObjectURL(brandImageFile)}
                              alt="Image preview"
                              className="w-32 h-32 object-cover rounded-lg border border-gray-200"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  
                  <div className="flex justify-end pt-2">
                    <Button
                      onClick={handleSaveBrand}
                      disabled={!brandName.trim() || isSaving || isUploadingImage}
                      variant="primary"
                    >
                      {isUploadingImage ? 'Uploading...' : isSaving ? 'Saving...' : 'Save Brand Info'}
                    </Button>
                  </div>
                </div>
              </div>
            </Card>

            {/* Password Change */}
            <Card className="animate-slide-in" style={{ animationDelay: '100ms' }}>
              <div className="p-6">
                <h2 className="text-lg font-semibold text-slate-900 mb-4">Change Password</h2>
                <div className="space-y-4">
                  <Input
                    label="Current Password *"
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                  />
                  <Input
                    label="New Password *"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password (min 6 characters)"
                  />
                  <Input
                    label="Confirm New Password *"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm new password"
                  />
                  <div className="flex justify-end">
                    <Button
                      onClick={handleChangePassword}
                      disabled={!currentPassword || !newPassword || !confirmPassword || isChangingPassword}
                      variant="primary"
                    >
                      {isChangingPassword ? 'Changing...' : 'Change Password'}
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          </div>
    </div>
  );
}

