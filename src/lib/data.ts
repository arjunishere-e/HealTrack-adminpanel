import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  updateDoc,
  type DocumentData,
  type QueryDocumentSnapshot,
  Timestamp,
  where,
} from 'firebase/firestore'

import { db, supabase } from './clients'
import { appConfig } from './config'
import type {
  BucketName,
  CollectionName,
  DashboardItem,
  ReviewStatus,
  StorageAsset,
} from './types'

const titleCandidates = ['title', 'name', 'headline', 'subject']
const descriptionCandidates = ['description', 'content', 'story', 'details', 'caption']
const locationCandidates = [
  'location',
  'reportedFrom',
  'reportLocation',
  'address',
  'placeName',
  'place',
  'city',
  'district',
  'area',
]
const uploaderCandidates = [
  'creatorName',
  'author',
  'authorName',
  'userName',
  'uploadedBy',
  'username',
  'reportedBy',
  'displayName',
]
const userIdCandidates = [
  'userId',
  'authorId',
  'creator',
  'uid',
  'reporterId',
  'reportedById',
  'uploadedById',
  'reportedByUid',
  'uploadedByUid',
  'ownerId',
  'ownerUid',
  'reportedUserId',
  'reportedUserUid',
]
const mediaUrlCandidates = [
  'mediaUrl',
  'fileUrl',
  'url',
  'downloadUrl',
  'imageUrl',
  'videoUrl',
  'photoUrl',
  'attachmentUrl',
]
const storagePathCandidates = [
  'storagePath',
  'filePath',
  'path',
  'assetPath',
  'imagePath',
  'videoPath',
  'attachmentPath',
]
const bucketCandidates = ['bucket', 'storageBucket']
const typeCandidates = ['fileType', 'mediaType', 'type', 'mimeType']
const fileNameCandidates = ['fileName', 'filename', 'imageName', 'videoName', 'mediaName']
const userNameCandidates = ['username', 'userName', 'displayName', 'name', 'fullName']
const userEmailCandidates = ['email', 'mail', 'userEmail']
const userIdLookupFields = ['uid', 'userId', 'authUid', 'id']

const reportsBucket = appConfig.supabase.reportsBucket
const storiesBucket = appConfig.supabase.storiesBucket
const userProfileCache = new Map<
  string,
  Promise<{ username?: string; email?: string } | undefined>
>()
const bucketAssetCache = new Map<string, Promise<StorageAsset[]>>()

const getString = (source: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) {
      return value
    }
  }

  return ''
}

const getBoolean = (source: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'boolean') {
      return value
    }
  }

  return false
}

const getFirstAttachment = (source: Record<string, unknown>) => {
  const attachments = source.attachments
  if (!Array.isArray(attachments) || !attachments.length) {
    return undefined
  }

  const firstAttachment = attachments[0]
  if (!firstAttachment || typeof firstAttachment !== 'object') {
    return undefined
  }

  return firstAttachment as Record<string, unknown>
}

const getNumber = (source: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'number') {
      return value
    }
  }

  return undefined
}

const normalizeSearchKey = (value: string) => value.trim().toLowerCase()

const getTimestampValue = (value: unknown) => {
  if (value instanceof Timestamp) {
    return value.toMillis()
  }

  if (typeof value === 'number') {
    return value
  }

  if (typeof value === 'string') {
    const parsed = Date.parse(value)
    return Number.isNaN(parsed) ? 0 : parsed
  }

  if (value && typeof value === 'object' && 'seconds' in value) {
    const seconds = value.seconds
    if (typeof seconds === 'number') {
      return seconds * 1000
    }
  }

  return 0
}

const formatDate = (value: number) => {
  if (!value) {
    return 'Unknown date'
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value)
}

const inferStatus = (data: Record<string, unknown>): ReviewStatus => {
  const status = getString(data, ['status', 'reviewStatus']).toLowerCase()
  if (status === 'submitted') {
    return 'pending'
  }

  if (status === 'pending' || status === 'approved' || status === 'rejected') {
    return status
  }

  if (getBoolean(data, ['approved', 'isApproved'])) {
    return 'approved'
  }

  if (getBoolean(data, ['rejected', 'isRejected'])) {
    return 'rejected'
  }

  if (Object.prototype.hasOwnProperty.call(data, 'status')) {
    return 'unknown'
  }

  return 'pending'
}

const inferBucket = (
  collectionName: CollectionName,
  data: Record<string, unknown>,
) => {
  const explicitBucket = getString(data, bucketCandidates)
  if (explicitBucket) {
    return explicitBucket
  }

  return collectionName === 'reports' ? reportsBucket : storiesBucket
}

const detectFileType = (value: string) => {
  const normalized = value.toLowerCase()
  if (
    normalized.includes('image') ||
    normalized.endsWith('.jpg') ||
    normalized.endsWith('.jpeg') ||
    normalized.endsWith('.png') ||
    normalized.endsWith('.webp')
  ) {
    return 'image'
  }

  if (
    normalized.includes('video') ||
    normalized.endsWith('.mp4') ||
    normalized.endsWith('.mov') ||
    normalized.endsWith('.webm')
  ) {
    return 'video'
  }

  return normalized || 'file'
}

const getPublicUrl = async (bucket: string, path: string, isPublic: boolean) => {
  if (!path) {
    return undefined
  }

  if (isPublic) {
    const { data } = supabase.storage.from(bucket).getPublicUrl(path)
    return data.publicUrl
  }

  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, 60 * 60)
  if (error) {
    return undefined
  }

  return data.signedUrl
}

const extractUserIdFromPath = (path: string) => {
  if (!path) {
    return ''
  }

  const segments = path.split('/').filter(Boolean)
  if (segments.length >= 2 && (segments[0] === 'reports' || segments[0] === 'stories')) {
    return segments[1]
  }

  return ''
}

const getUserProfile = async (userId: string) => {
  if (!userId || userId === 'Unknown user') {
    return undefined
  }

  const existingRequest = userProfileCache.get(userId)
  if (existingRequest) {
    return existingRequest
  }

  const readProfile = (data: Record<string, unknown>) => {
    const username = getString(data, userNameCandidates) || undefined
    const email = getString(data, userEmailCandidates) || undefined

    if (!username && !email) {
      return undefined
    }

    return { username, email }
  }

  const request = getDoc(doc(db, 'users', userId))
    .then(async (snapshot) => {
      if (snapshot.exists()) {
        const directProfile = readProfile(snapshot.data() as Record<string, unknown>)
        if (directProfile) {
          return directProfile
        }
      }

      for (const field of userIdLookupFields) {
        const result = await getDocs(
          query(collection(db, 'users'), where(field, '==', userId), limit(1)),
        )

        const matchedDoc = result.docs[0]
        if (!matchedDoc) {
          continue
        }

        const matchedProfile = readProfile(matchedDoc.data() as Record<string, unknown>)
        if (matchedProfile) {
          return matchedProfile
        }
      }

      return undefined
    })
    .catch(() => undefined)

  userProfileCache.set(userId, request)
  return request
}

const getNestedString = (source: Record<string, unknown>, keys: string[]) => {
  for (const key of keys) {
    const value = source[key]
    if (typeof value === 'string' && value.trim()) {
      return value
    }

    if (value && typeof value === 'object') {
      const nested = getString(value as Record<string, unknown>, [
        'uid',
        'userId',
        'authorId',
        'ownerId',
        'displayName',
        'email',
      ])

      if (nested) {
        return nested
      }
    }
  }

  return ''
}

const formatCoordinateLocation = (source: Record<string, unknown>) => {
  const latitude = getNumber(source, ['latitude', 'lat', '_latitude'])
  const longitude = getNumber(source, ['longitude', 'lng', 'lon', '_longitude'])

  if (latitude === undefined || longitude === undefined) {
    return ''
  }

  return `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`
}

const formatLocationValue = (value: unknown): string => {
  if (typeof value === 'string' && value.trim()) {
    return value.trim()
  }

  if (!value || typeof value !== 'object') {
    return ''
  }

  const record = value as Record<string, unknown>
  const joinedAddress = [
    getString(record, ['placeName', 'name', 'title']),
    getString(record, ['address', 'street', 'line1']),
    getString(record, ['area', 'district', 'locality']),
    getString(record, ['city', 'town', 'village']),
    getString(record, ['state', 'region']),
    getString(record, ['country']),
  ]
    .filter(Boolean)
    .join(', ')

  if (joinedAddress) {
    return joinedAddress
  }

  const coordinateLocation = formatCoordinateLocation(record)
  if (coordinateLocation) {
    return coordinateLocation
  }

  return getString(record, ['formattedAddress', 'label', 'description'])
}

const extractLocation = (source: Record<string, unknown>) => {
  for (const key of locationCandidates) {
    const formatted = formatLocationValue(source[key])
    if (formatted) {
      return formatted
    }
  }

  for (const key of ['location', 'reportedFrom', 'address']) {
    const nested = source[key]
    const formatted = formatLocationValue(nested)
    if (formatted) {
      return formatted
    }
  }

  const topLevelCoordinates = formatCoordinateLocation(source)
  if (topLevelCoordinates) {
    return topLevelCoordinates
  }

  return 'Unknown location'
}

const listBucketAssetsRecursively = async (
  bucket: string,
  bucketName: BucketName,
  isPublic: boolean,
  prefix = '',
): Promise<StorageAsset[]> => {
  const { data, error } = await supabase.storage
    .from(bucket)
    .list(prefix, { limit: 100, offset: 0, sortBy: { column: 'updated_at', order: 'desc' } })

  if (error) {
    throw error
  }

  const assets = await Promise.all(
    (data ?? []).map(async (item) => {
      const path = prefix ? `${prefix}/${item.name}` : item.name

      if (!item.metadata) {
        return listBucketAssetsRecursively(bucket, bucketName, isPublic, path)
      }

      const publicUrl = await getPublicUrl(bucket, path, isPublic)

      return {
        id: `${bucketName}-${item.id ?? path}`,
        name: item.name,
        bucket: bucketName,
        path,
        searchKey: normalizeSearchKey(path),
        size: item.metadata?.size ?? 0,
        updatedAt: item.updated_at ?? '',
        publicUrl,
      } satisfies StorageAsset
    }),
  )

  return assets.flat()
}

const getBucketAssets = async (bucket: string, bucketName: BucketName, isPublic: boolean) => {
  const cacheKey = `${bucketName}:${bucket}`
  const existingRequest = bucketAssetCache.get(cacheKey)
  if (existingRequest) {
    return existingRequest
  }

  const request = listBucketAssetsRecursively(bucket, bucketName, isPublic)
  bucketAssetCache.set(cacheKey, request)
  return request
}

const findMatchingAsset = async (
  collectionName: CollectionName,
  docId: string,
  data: Record<string, unknown>,
  createdAtValue: number,
) => {
  const bucket = inferBucket(collectionName, data)
  const bucketName = collectionName === 'reports' ? 'reports' : 'stories'
  const isPublic =
    bucket === reportsBucket
      ? appConfig.supabase.reportsBucketPublic
      : appConfig.supabase.storiesBucketPublic

  const assets = await getBucketAssets(bucket, bucketName, isPublic)
  if (!assets.length) {
    return undefined
  }

  const candidates = [
    getString(data, storagePathCandidates),
    getString(data, fileNameCandidates),
    getString(data, mediaUrlCandidates),
    getString(data, userIdCandidates),
    docId,
  ]
    .map((value) => normalizeSearchKey(value))
    .filter(Boolean)

  const scored = assets
    .map((asset) => {
      let score = 0

      for (const candidate of candidates) {
        if (asset.searchKey === candidate) {
          score += 120
        } else if (asset.searchKey.endsWith(`/${candidate}`)) {
          score += 90
        } else if (asset.name.toLowerCase() === candidate) {
          score += 80
        } else if (asset.searchKey.includes(candidate)) {
          score += 40
        }
      }

      if (createdAtValue && asset.updatedAt) {
        const distance = Math.abs(Date.parse(asset.updatedAt) - createdAtValue)
        if (Number.isFinite(distance)) {
          if (distance < 5 * 60 * 1000) {
            score += 30
          } else if (distance < 60 * 60 * 1000) {
            score += 20
          } else if (distance < 24 * 60 * 60 * 1000) {
            score += 10
          }
        }
      }

      return { asset, score }
    })
    .filter((entry) => entry.score > 0)
    .sort((left, right) => right.score - left.score)

  return scored[0]?.asset
}

const resolveMediaUrl = async (
  collectionName: CollectionName,
  docId: string,
  data: Record<string, unknown>,
  createdAtValue: number,
) => {
  const attachment = getFirstAttachment(data)
  const attachmentUrl = attachment ? getString(attachment, ['publicUrl', ...mediaUrlCandidates]) : ''
  if (attachmentUrl) {
    return attachmentUrl
  }

  const inlineUrl = getString(data, mediaUrlCandidates)
  if (inlineUrl) {
    return inlineUrl
  }

  const storagePath =
    getString(data, storagePathCandidates) ||
    (attachment ? getString(attachment, ['path', ...storagePathCandidates]) : '')
  const bucket =
    (attachment ? getString(attachment, ['bucket']) : '') || inferBucket(collectionName, data)
  const isPublic =
    bucket === reportsBucket
      ? appConfig.supabase.reportsBucketPublic
      : appConfig.supabase.storiesBucketPublic

  if (!storagePath) {
    const matchedAsset = await findMatchingAsset(collectionName, docId, data, createdAtValue)
    return matchedAsset?.publicUrl
  }

  return getPublicUrl(bucket, storagePath, isPublic)
}

const normalizeDoc = async (
  snapshot: QueryDocumentSnapshot<DocumentData, DocumentData>,
  collectionName: CollectionName,
): Promise<DashboardItem> => {
  const raw = snapshot.data() as Record<string, unknown>
  const attachment = getFirstAttachment(raw)
  const createdAtValue = getTimestampValue(
    raw.createdAt ?? raw.timestamp ?? raw.updatedAt,
  )
  const title =
    getString(raw, titleCandidates) ||
    `${collectionName === 'reports' ? 'Report' : 'Story'} ${snapshot.id.slice(0, 6)}`
  const storagePath =
    getString(raw, storagePathCandidates) ||
    (attachment ? getString(attachment, ['path', ...storagePathCandidates]) : '')
  const bucket =
    (attachment ? getString(attachment, ['bucket']) : '') || inferBucket(collectionName, raw)
  const matchedAsset = storagePath
    ? undefined
    : await findMatchingAsset(collectionName, snapshot.id, raw, createdAtValue)
  const inferredUserId =
    getString(raw, userIdCandidates) ||
    getNestedString(raw, ['user', 'author', 'owner', 'reportedBy', 'uploadedBy']) ||
    extractUserIdFromPath(storagePath) ||
    extractUserIdFromPath(matchedAsset?.path ?? '')
  const userId = inferredUserId || 'Unknown user'
  const explicitUploader = getString(raw, uploaderCandidates)
  const userProfile = explicitUploader ? undefined : await getUserProfile(userId)
  const location = extractLocation(raw)
  const fileType = detectFileType(
    (attachment ? getString(attachment, ['evidenceType', 'mimeType']) : '') ||
      getString(raw, typeCandidates) ||
      storagePath ||
      matchedAsset?.path ||
      getString(raw, mediaUrlCandidates),
  )

  return {
    id: snapshot.id,
    collection: collectionName,
    title,
    description: getString(raw, descriptionCandidates) || 'No description provided.',
    uploader: explicitUploader || userProfile?.username || userId,
    userId: userProfile?.email || userId,
    location,
    createdAtLabel: formatDate(createdAtValue),
    createdAtValue,
    status: inferStatus(raw),
    published: getBoolean(raw, ['published', 'isPublished', 'pushedToApp']),
    fileType,
    mediaUrl:
      matchedAsset?.publicUrl ||
      (await resolveMediaUrl(collectionName, snapshot.id, raw, createdAtValue)),
    storagePath: storagePath || matchedAsset?.path || undefined,
    bucket,
    raw,
  }
}

export const subscribeToCollection = (
  collectionName: CollectionName,
  onData: (items: DashboardItem[]) => void,
  onError: (message: string) => void,
) => {
  const collectionRef = collection(db, collectionName)

  return onSnapshot(
    collectionRef,
    (snapshot) => {
      Promise.all(snapshot.docs.map((item) => normalizeDoc(item, collectionName)))
        .then((items) => {
          const orderedItems = items.sort(
            (left, right) => right.createdAtValue - left.createdAtValue,
          )
          onData(orderedItems)
        })
        .catch((error: unknown) => {
          onError(error instanceof Error ? error.message : 'Failed to parse Firestore data.')
        })
    },
    (error) => {
      onError(error.message)
    },
  )
}

export const updateReviewDecision = async (
  collectionName: CollectionName,
  id: string,
  status: Exclude<ReviewStatus, 'unknown'>,
) => {
  await updateDoc(doc(db, collectionName, id), {
    status,
    approved: status === 'approved',
    rejected: status === 'rejected',
    reviewedAt: new Date().toISOString(),
  })
}

export const reportToAuthority = async (id: string) => {
  await updateDoc(doc(db, 'reports', id), {
    status: 'approved',
    approved: true,
    rejected: false,
    reportedToAuthority: true,
    reportedAt: new Date().toISOString(),
  })
}

export const deleteDashboardItem = async (collectionName: CollectionName, id: string) => {
  await deleteDoc(doc(db, collectionName, id))
}

export const togglePublished = async (
  collectionName: CollectionName,
  id: string,
  published: boolean,
) => {
  await updateDoc(doc(db, collectionName, id), {
    published,
    pushedToApp: published,
    publishedAt: published ? new Date().toISOString() : null,
  })
}

export const fetchStorageAssets = async () => {
  const [reportAssets, storyAssets] = await Promise.all([
    getBucketAssets(
      reportsBucket,
      'reports',
      appConfig.supabase.reportsBucketPublic,
    ),
    getBucketAssets(
      storiesBucket,
      'stories',
      appConfig.supabase.storiesBucketPublic,
    ),
  ])

  return [...reportAssets, ...storyAssets].sort((left, right) => {
    return Date.parse(right.updatedAt || '1970-01-01') - Date.parse(left.updatedAt || '1970-01-01')
  })
}