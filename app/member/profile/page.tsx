"use client"

import { MemberPageHeading } from "@/components/member/page-heading"
import { useEffect, useState } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { Skeleton } from "@/components/skeleton-loader"
import { User, Mail, Phone, Building, Briefcase, Save, Github, Globe, Linkedin, ExternalLink } from "lucide-react"
import { Switch } from "@/components/ui/switch"
import Link from "next/link"

export default function ProfilePage() {
  const [memberData, setMemberData] = useState<any>(null)
  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    organization: "",
    designation: "",
    interests: "",
    publicBio: "",
    publicSkills: "",
    githubUrl: "",
    linkedinUrl: "",
    websiteUrl: "",
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profileVisible, setProfileVisible] = useState(false)
  const [publicSlug, setPublicSlug] = useState<string | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    fetchMemberData()
  }, [])

  const fetchMemberData = async () => {
    try {
      const res = await fetch("/api/member/profile")
      const data = await res.json()
      if (data.success) {
        setMemberData(data.data)
        setFormData({
          name: data.data.name || "",
          phone: data.data.phone || "",
          organization: data.data.organization || "",
          designation: data.data.designation || "",
          interests: data.data.interests || "",
          publicBio: data.data.publicBio || "",
          publicSkills: data.data.publicSkills || "",
          githubUrl: data.data.githubUrl || "",
          linkedinUrl: data.data.linkedinUrl || "",
          websiteUrl: data.data.websiteUrl || "",
        })
        setProfileVisible(Boolean(data.data.profileVisible))
        setPublicSlug(data.data.publicSlug || null)
      }
    } catch (error) {
      console.error("Error fetching member data:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    try {
      const res = await fetch("/api/member/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formData, profileVisible }),
      })

      const data = await res.json()

      if (data.success) {
        toast({
          title: "Success!",
          description: "Profile updated successfully",
        })
        setMemberData(data.data)
        setProfileVisible(Boolean(data.data.profileVisible))
        setPublicSlug(data.data.publicSlug || null)
      } else {
        throw new Error(data.error || "Failed to update profile")
      }
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error && error.message !== "Failed to update profile"
          ? error.message
          : "Failed to update profile. Please try again.",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-9 w-64 mb-2" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-20 w-20 rounded-full mb-4" />
              <Skeleton className="h-4 w-full mb-2" />
              <Skeleton className="h-4 w-3/4" />
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <MemberPageHeading title="My profile" description="Update your personal information and public profile." />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Profile Info Card */}
        <Card>
          <CardHeader>
            <CardTitle>Profile Information</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/20">
                <User className="h-10 w-10 text-primary" />
              </div>
              <div className="min-w-0">
                <p className="break-words text-lg font-semibold">{memberData?.name}</p>
                <p className="break-all text-sm text-muted-foreground">{memberData?.membershipId}</p>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <div className="flex items-center gap-2 text-gray-600">
                <Mail className="h-4 w-4 shrink-0" />
                <span className="break-all">{memberData?.email}</span>
              </div>
              <div className="flex items-center gap-2 text-gray-600">
                <Phone className="h-4 w-4" />
                <span>{memberData?.phone}</span>
              </div>
              {memberData?.organization && (
                <div className="flex items-center gap-2 text-gray-600">
                  <Building className="h-4 w-4" />
                  <span>{memberData?.organization}</span>
                </div>
              )}
              {memberData?.designation && (
                <div className="flex items-center gap-2 text-gray-600">
                  <Briefcase className="h-4 w-4" />
                  <span>{memberData?.designation}</span>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Edit Form */}
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>Edit Profile</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name *</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number *</Label>
                  <Input
                    id="phone"
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="organization">Organization</Label>
                  <Input
                    id="organization"
                    value={formData.organization}
                    onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="designation">Designation</Label>
                  <Input
                    id="designation"
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="interests">Interests & Skills</Label>
                <Textarea
                  id="interests"
                  value={formData.interests}
                  onChange={(e) => setFormData({ ...formData, interests: e.target.value })}
                  rows={4}
                  placeholder="e.g., Python, Linux, Web Development, Open Source Contributions..."
                />
              </div>

              <div className="flex gap-3">
                <Button type="submit" disabled={saving}>
                  <Save className="h-4 w-4 mr-2" />
                  {saving ? "Saving..." : "Save Changes"}
                </Button>
                <Button type="button" variant="outline" onClick={fetchMemberData}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Public Profile */}
      <Card>
        <CardHeader>
          <CardTitle>Public Profile</CardTitle>
          <p className="text-sm text-gray-600 mt-1">
            Your public profile appears in the FOSS Andhra member directory at fossap.in/members — a portfolio page
            recruiters and open source communities can browse. Use the switch below to hide it at any time. Your phone
            and email are never shown.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4 rounded-lg border p-4">
            <div>
              <p className="font-medium">Show my profile in the member directory</p>
              <p className="text-sm text-gray-500">
                {profileVisible
                  ? publicSlug
                    ? `Your public page: fossap.in/members/${publicSlug}`
                    : "Your public page will be created when you save."
                  : "Your profile is currently hidden. Turning this on restores your public page."}
              </p>
            </div>
            <Switch
              checked={profileVisible}
              onCheckedChange={setProfileVisible}
              aria-label="Show profile in member directory"
            />
          </div>
          {profileVisible && publicSlug && (
            <div className="flex gap-3">
              <Link href={`/members/${publicSlug}`} target="_blank">
                <Button variant="outline" size="sm">
                  <ExternalLink className="h-4 w-4 mr-2" /> View my public page
                </Button>
              </Link>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 space-y-2">
              <Label htmlFor="publicBio">Short bio (shown publicly)</Label>
              <Textarea
                id="publicBio"
                rows={3}
                maxLength={600}
                placeholder="One or two sentences about who you are and what you're building."
                value={formData.publicBio}
                onChange={(e) => setFormData({ ...formData, publicBio: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="publicSkills">Public skills (comma separated)</Label>
              <Input
                id="publicSkills"
                placeholder="e.g. Python, React, Linux, design"
                value={formData.publicSkills}
                onChange={(e) => setFormData({ ...formData, publicSkills: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="githubUrl">GitHub URL</Label>
              <Input
                id="githubUrl"
                type="url"
                placeholder="https://github.com/username"
                value={formData.githubUrl}
                onChange={(e) => setFormData({ ...formData, githubUrl: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="linkedinUrl">LinkedIn URL</Label>
              <Input
                id="linkedinUrl"
                type="url"
                placeholder="https://linkedin.com/in/username"
                value={formData.linkedinUrl}
                onChange={(e) => setFormData({ ...formData, linkedinUrl: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="websiteUrl">Website / portfolio</Label>
              <Input
                id="websiteUrl"
                type="url"
                placeholder="https://your-site.dev"
                value={formData.websiteUrl}
                onChange={(e) => setFormData({ ...formData, websiteUrl: e.target.value })}
              />
            </div>
          </div>
          <p className="text-xs text-gray-500">
            Press “Save Changes” above to apply these public profile settings too.
          </p>
        </CardContent>
      </Card>

      {/* Account Information */}
      <Card>
        <CardHeader>
          <CardTitle>Account Information</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-sm">
            <div>
              <p className="text-gray-600 mb-1">Email</p>
              <p className="font-semibold">{memberData?.email}</p>
              <p className="text-xs text-gray-500 mt-1">Cannot be changed</p>
            </div>
            <div>
              <p className="text-gray-600 mb-1">Member Since</p>
              <p className="font-semibold">
                {new Date(memberData?.joinDate).toLocaleDateString()}
              </p>
            </div>
            <div>
              <p className="text-gray-600 mb-1">Last Login</p>
              <p className="font-semibold">
                {memberData?.lastLogin
                  ? new Date(memberData.lastLogin).toLocaleDateString()
                  : "N/A"}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
