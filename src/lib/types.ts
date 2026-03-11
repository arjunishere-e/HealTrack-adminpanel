export type CollectionName = 'reports' | 'stories'

export type ReviewStatus = 'pending' | 'approved' | 'rejected' | 'unknown'

export type DashboardItem = {
  id: string
  collection: CollectionName
  title: string
  description: string
  uploader: string
  userId: string
  location: string
  createdAtLabel: string
  createdAtValue: number
  status: ReviewStatus
  published: boolean
  fileType: string
  mediaUrl?: string
  storagePath?: string
  bucket?: string
  raw: Record<string, unknown>
}

export type BucketName = 'reports' | 'stories'

export type StorageAsset = {
  id: string
  name: string
  bucket: BucketName
  path: string
  searchKey: string
  size: number
  updatedAt: string
  publicUrl?: string
}