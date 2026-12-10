import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import type { User } from 'firebase/auth';
import { db, storage } from './firebase.ts';
import { handleFirestoreError, OperationType } from './firestoreErrors.ts';
import type {
  ItemMatch,
  ItemStatus,
  LostFoundItem,
  OwnershipClaim,
  UserNotification,
} from '../shared/types.ts';

export const BOOTSTRAP_ADMIN_EMAIL = 'shivashankar8467@gmail.com';

function tsToIso(value: unknown): string {
  if (!value) return new Date().toISOString();
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    return ((value as Timestamp).toDate()).toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function clampString(val: string | undefined | null, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

export function generateClientId(prefix: string): string {
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now()}_${randomPart}`;
}

export async function checkIsAdmin(user: User | null): Promise<boolean> {
  if (!user || !user.emailVerified) return false;
  if (user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    // Non-admins may get permission-denied on non-existent doc check if rules tighten,
    // though our rules allow owner get on admins/{uid}. Log safely without crashing login.
    console.warn('Admin status check note:', error instanceof Error ? error.message : String(error));
    return false;
  }
}

const inFlightProfiles = new Map<string, Promise<void>>();

export async function ensureUserProfile(user: User, displayNameOverride?: string): Promise<void> {
  const uid = user.uid;
  const inflight = inFlightProfiles.get(uid);
  if (inflight) {
    return inflight;
  }

  const run = (async () => {
    const displayName = clampString(
      displayNameOverride || user.displayName || user.email?.split('@')[0] || 'Community Member',
      80
    );
    const userRef = doc(db, 'users', uid);
    const contactRef = doc(db, 'users', uid, 'private', 'contact');

    try {
      const existing = await getDoc(userRef);
      if (!existing.exists()) {
        const isBootstrap =
          user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && user.emailVerified;
        await setDoc(userRef, {
          uid,
          displayName,
          role: isBootstrap ? 'admin' : 'member',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (displayNameOverride && existing.data()?.displayName !== displayName) {
        await updateDoc(userRef, {
          displayName,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }

    if (user.email) {
      try {
        const contactSnap = await getDoc(contactRef);
        if (!contactSnap.exists()) {
          await setDoc(contactRef, {
            uid,
            email: clampString(user.email, 160),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `users/${uid}/private/contact`);
      }
    }
  })();

  inFlightProfiles.set(uid, run);
  try {
    await run;
  } finally {
    inFlightProfiles.delete(uid);
  }
}

export async function compressImageFile(file: File): Promise<{ blob: Blob; base64: string; mimeType: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file is not a valid image.'));
      img.onload = () => {
        const maxDim = 1200;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Image compression failed.'));
              return;
            }
            const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
            const base64 = dataUrl.split(',')[1] || '';
            resolve({ blob, base64, mimeType: 'image/jpeg' });
          },
          'image/jpeg',
          0.82
        );
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function uploadItemPhoto(userId: string, blob: Blob, fileName: string): Promise<string> {
  const safeName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 48) || 'photo.jpg';
  const storageRef = ref(storage, `items/${userId}/${Date.now()}_${safeName}.jpg`);
  await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
  return getDownloadURL(storageRef);
}

export interface CreateItemPayload {
  type: 'lost' | 'found';
  title: string;
  description: string;
  category: string;
  location: string;
  dateOccurred: string;
  photoUrl?: string;
  color?: string;
  brand?: string;
  tags?: string[];
  aiSummary?: string;
  verificationPrompt?: string;
  secretDetail?: string;
}

export async function createLostFoundItem(
  user: User,
  payload: CreateItemPayload
): Promise<LostFoundItem> {
  const itemId = generateClientId('item');
  const reporterName = clampString(
    user.displayName || user.email?.split('@')[0] || 'Member',
    80
  );

  const cleanTags = (payload.tags || [])
    .map((t) => clampString(t, 40))
    .filter(Boolean)
    .slice(0, 10);

  const itemDoc: Record<string, unknown> = {
    type: payload.type,
    title: clampString(payload.title, 120),
    description: clampString(payload.description, 2000),
    category: clampString(payload.category || 'Other', 60),
    location: clampString(payload.location, 160),
    dateOccurred: clampString(payload.dateOccurred, 20),
    status: 'open',
    reporterId: user.uid,
    reporterName,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (payload.photoUrl) itemDoc.photoUrl = clampString(payload.photoUrl, 1000);
  if (payload.color) itemDoc.color = clampString(payload.color, 50);
  if (payload.brand) itemDoc.brand = clampString(payload.brand, 80);
  if (cleanTags.length > 0) itemDoc.tags = cleanTags;
  if (payload.aiSummary) itemDoc.aiSummary = clampString(payload.aiSummary, 600);
  if (payload.verificationPrompt) {
    itemDoc.verificationPrompt = clampString(payload.verificationPrompt, 240);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'items', itemId), itemDoc);

  if (payload.secretDetail && payload.secretDetail.trim().length >= 2) {
    batch.set(doc(db, 'items', itemId, 'private', 'verification'), {
      ownerId: user.uid,
      secretDetail: clampString(payload.secretDetail, 500),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `items/${itemId}`);
  }

  return {
    id: itemId,
    type: payload.type,
    title: String(itemDoc.title),
    description: String(itemDoc.description),
    category: String(itemDoc.category),
    location: String(itemDoc.location),
    dateOccurred: String(itemDoc.dateOccurred),
    photoUrl: itemDoc.photoUrl ? String(itemDoc.photoUrl) : undefined,
    status: 'open',
    reporterId: user.uid,
    reporterName,
    color: itemDoc.color ? String(itemDoc.color) : undefined,
    brand: itemDoc.brand ? String(itemDoc.brand) : undefined,
    tags: cleanTags,
    aiSummary: itemDoc.aiSummary ? String(itemDoc.aiSummary) : undefined,
    verificationPrompt: itemDoc.verificationPrompt
      ? String(itemDoc.verificationPrompt)
      : undefined,
    createdAtIso: new Date().toISOString(),
  };
}

export async function fetchPublicItems(): Promise<LostFoundItem[]> {
  try {
    const q = query(
      collection(db, 'items'),
      where('status', 'in', ['open', 'matched', 'claimed', 'resolved']),
      limit(80)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          type: data.type,
          title: data.title,
          description: data.description,
          category: data.category,
          location: data.location,
          dateOccurred: data.dateOccurred,
          photoUrl: data.photoUrl,
          status: data.status,
          reporterId: data.reporterId,
          reporterName: data.reporterName,
          color: data.color,
          brand: data.brand,
          tags: Array.isArray(data.tags) ? data.tags : [],
          aiSummary: data.aiSummary,
          verificationPrompt: data.verificationPrompt,
          createdAtIso: tsToIso(data.createdAt),
        } as LostFoundItem;
      })
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }
}

export async function fetchAllItemsForAdmin(): Promise<LostFoundItem[]> {
  try {
    const q = query(collection(db, 'items'), limit(100));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          ...data,
          createdAtIso: tsToIso(data.createdAt),
        } as LostFoundItem;
      })
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'items');
  }
}

export async function fetchItemSecretDetail(itemId: string): Promise<string | null> {
  const path = `items/${itemId}/private/verification`;
  try {
    const snap = await getDoc(doc(db, 'items', itemId, 'private', 'verification'));
    if (!snap.exists()) return null;
    return String(snap.data().secretDetail || '');
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateItemStatus(itemId: string, status: ItemStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'items', itemId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `items/${itemId}`);
  }
}

export async function deleteItemRecord(itemId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'items', itemId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `items/${itemId}`);
  }
}

export async function persistMatchAndNotify(params: {
  actorUid: string;
  lostItem: LostFoundItem;
  foundItem: LostFoundItem;
  score: number;
  reasons: string[];
}): Promise<void> {
  const matchId = generateClientId('match');
  const batch = writeBatch(db);

  batch.set(doc(db, 'matches', matchId), {
    lostItemId: params.lostItem.id,
    foundItemId: params.foundItem.id,
    lostOwnerId: params.lostItem.reporterId,
    foundOwnerId: params.foundItem.reporterId,
    lostItemTitle: clampString(params.lostItem.title, 120),
    foundItemTitle: clampString(params.foundItem.title, 120),
    score: Math.round(params.score),
    reasons: params.reasons.slice(0, 8).map((r) => clampString(r, 160)),
    status: 'pending',
    createdBy: params.actorUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  // Notify the opposite party if different from the actor
  const recipientId =
    params.actorUid === params.lostItem.reporterId
      ? params.foundItem.reporterId
      : params.lostItem.reporterId;

  if (recipientId && recipientId !== params.actorUid) {
    const notifId = generateClientId('notif');
    batch.set(doc(db, 'notifications', notifId), {
      userId: recipientId,
      type: 'match',
      title: `Potential ${Math.round(params.score)}% Match Found`,
      message: clampString(
        `"${params.lostItem.title}" matched "${params.foundItem.title}" (${params.reasons[0] || 'High attribute similarity'}).`,
        400
      ),
      relatedItemId: params.foundItem.id,
      matchScore: Math.round(params.score),
      read: false,
      createdBy: params.actorUid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `matches/${matchId}`);
  }
}

export async function fetchUserMatches(uid: string, isAdmin: boolean): Promise<ItemMatch[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'matches'), limit(80)));
      return snap.docs.map((d) => ({
        id: d.id,
        ...d.data(),
        createdAtIso: tsToIso(d.data().createdAt),
      })) as ItemMatch[];
    }
    const [lostSnap, foundSnap] = await Promise.all([
      getDocs(query(collection(db, 'matches'), where('lostOwnerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'matches'), where('foundOwnerId', '==', uid), limit(50))),
    ]);
    const map = new Map<string, ItemMatch>();
    for (const d of [...lostSnap.docs, ...foundSnap.docs]) {
      map.set(d.id, {
        id: d.id,
        ...d.data(),
        createdAtIso: tsToIso(d.data().createdAt),
      } as ItemMatch);
    }
    return Array.from(map.values()).sort((a, b) => b.score - a.score);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'matches');
  }
}

export async function submitOwnershipClaim(params: {
  claimant: User;
  item: LostFoundItem;
  proofDescription: string;
  verificationAnswer: string;
  aiConfidence?: number;
  aiReasoning?: string;
}): Promise<OwnershipClaim> {
  const claimId = generateClientId('claim');
  const claimantName = clampString(
    params.claimant.displayName || params.claimant.email?.split('@')[0] || 'Claimant',
    80
  );

  const claimData: Record<string, unknown> = {
    itemId: params.item.id,
    itemTitle: clampString(params.item.title, 120),
    itemType: params.item.type,
    claimantId: params.claimant.uid,
    claimantName,
    itemOwnerId: params.item.reporterId,
    proofDescription: clampString(params.proofDescription, 1500),
    verificationAnswer: clampString(params.verificationAnswer, 500),
    status: 'pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (typeof params.aiConfidence === 'number') {
    claimData.aiConfidence = Math.max(0, Math.min(100, Math.round(params.aiConfidence)));
  }
  if (params.aiReasoning) {
    claimData.aiReasoning = clampString(params.aiReasoning, 500);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'claims', claimId), claimData);

  const notifId = generateClientId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    userId: params.item.reporterId,
    type: 'claim_received',
    title: 'New Ownership Verification Claim',
    message: clampString(
      `${claimantName} submitted a verification claim for "${params.item.title}".`,
      400
    ),
    relatedItemId: params.item.id,
    read: false,
    createdBy: params.claimant.uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `claims/${claimId}`);
  }

  return {
    id: claimId,
    itemId: params.item.id,
    itemTitle: params.item.title,
    itemType: params.item.type,
    claimantId: params.claimant.uid,
    claimantName,
    itemOwnerId: params.item.reporterId,
    proofDescription: String(claimData.proofDescription),
    verificationAnswer: String(claimData.verificationAnswer),
    aiConfidence: params.aiConfidence,
    aiReasoning: params.aiReasoning,
    status: 'pending',
    createdAtIso: new Date().toISOString(),
  };
}

export async function fetchClaimsForUser(uid: string, isAdmin: boolean): Promise<OwnershipClaim[]> {
  try {
    if (isAdmin) {
      const snap = await getDocs(query(collection(db, 'claims'), limit(80)));
      return snap.docs
        .map((d) => ({
          id: d.id,
          ...d.data(),
          createdAtIso: tsToIso(d.data().createdAt),
        }))
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || '')) as OwnershipClaim[];
    }

    const [asClaimant, asOwner] = await Promise.all([
      getDocs(query(collection(db, 'claims'), where('claimantId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'claims'), where('itemOwnerId', '==', uid), limit(50))),
    ]);

    const map = new Map<string, OwnershipClaim>();
    for (const d of [...asClaimant.docs, ...asOwner.docs]) {
      map.set(d.id, {
        id: d.id,
        ...d.data(),
        createdAtIso: tsToIso(d.data().createdAt),
      } as OwnershipClaim);
    }
    return Array.from(map.values()).sort((a, b) =>
      (b.createdAtIso || '').localeCompare(a.createdAtIso || '')
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'claims');
  }
}

export async function reviewOwnershipClaim(params: {
  reviewerUid: string;
  claim: OwnershipClaim;
  decision: 'approved' | 'rejected';
  reviewerNote?: string;
}): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'claims', params.claim.id), {
    status: params.decision,
    reviewerNote: clampString(params.reviewerNote || '', 500),
    updatedAt: serverTimestamp(),
  });

  if (params.decision === 'approved') {
    batch.update(doc(db, 'items', params.claim.itemId), {
      status: 'resolved',
      updatedAt: serverTimestamp(),
    });
  }

  const notifId = generateClientId('notif');
  batch.set(doc(db, 'notifications', notifId), {
    userId: params.claim.claimantId,
    type: params.decision === 'approved' ? 'claim_approved' : 'claim_rejected',
    title:
      params.decision === 'approved'
        ? 'Ownership Claim Approved'
        : 'Ownership Claim Declined',
    message: clampString(
      params.decision === 'approved'
        ? `Your ownership verification for "${params.claim.itemTitle}" was approved. Check handoff notes.`
        : `Your claim for "${params.claim.itemTitle}" was not verified. ${params.reviewerNote || ''}`,
      400
    ),
    relatedItemId: params.claim.itemId,
    read: false,
    createdBy: params.reviewerUid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `claims/${params.claim.id}`);
  }
}

export function subscribeUserNotifications(
  uid: string,
  onUpdate: (notifications: UserNotification[]) => void
): Unsubscribe {
  const q = query(
    collection(db, 'notifications'),
    where('userId', '==', uid),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          id: d.id,
          ...d.data(),
          createdAtIso: tsToIso(d.data().createdAt),
        }))
        .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || '')) as UserNotification[];
      onUpdate(items);
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'notifications');
    }
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${notificationId}`);
  }
}
