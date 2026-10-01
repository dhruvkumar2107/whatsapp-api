import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { handleApiError, UnauthorizedError, BadRequestError } from '@/lib/errors'
import { encrypt } from '@/lib/encryption'
import prisma from '@/lib/prisma'

const GRAPH_API_BASE = 'https://graph.facebook.com/v18.0'

const connectDirectSchema = z.object({
  accessToken: z.string().min(10, 'Access token is required'),
  phoneNumberId: z.string().min(1, 'Phone Number ID is required'),
  wabaId: z.string().min(1, 'WhatsApp Business Account ID is required'),
  phoneNumber: z.string().min(1, 'Phone number is required'),
  businessName: z.string().min(1, 'Business name is required'),
})

/** Validate the token and phone number ID against the Meta Graph API */
async function validateMetaCredentials(accessToken: string, phoneNumberId: string, wabaId: string) {
  // 1. Check phone number ID is valid
  const phoneRes = await fetch(
    `${GRAPH_API_BASE}/${phoneNumberId}?fields=id,display_phone_number,verified_name,quality_rating,status&access_token=${accessToken}`
  )
  const phoneData = await phoneRes.json() as Record<string, unknown>
  if (phoneData.error) {
    const err = phoneData.error as Record<string, unknown>
    throw new BadRequestError(`Meta API error: ${err.message as string}`)
  }

  // 2. Check WABA ID belongs to the same account
  const wabaRes = await fetch(
    `${GRAPH_API_BASE}/${wabaId}?fields=id,name&access_token=${accessToken}`
  )
  const wabaData = await wabaRes.json() as Record<string, unknown>
  if (wabaData.error) {
    const err = wabaData.error as Record<string, unknown>
    throw new BadRequestError(`WABA validation error: ${err.message as string}`)
  }

  return {
    verifiedName: (phoneData.verified_name as string) || null,
    qualityRating: (phoneData.quality_rating as string) || null,
    displayPhoneNumber: (phoneData.display_phone_number as string) || null,
    wabaName: (wabaData.name as string) || null,
    phoneStatus: (phoneData.status as string) || 'CONNECTED',
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth()
    if (!session?.user?.id) throw new UnauthorizedError()
    if (!session.user.workspaceId) throw new UnauthorizedError('No workspace associated with this account')

    const body = await request.json()
    const validated = connectDirectSchema.parse(body)

    // Validate credentials against Meta API before saving
    const meta = await validateMetaCredentials(
      validated.accessToken,
      validated.phoneNumberId,
      validated.wabaId,
    )

    // Disconnect any existing account for this workspace
    await prisma.whatsAppAccount.updateMany({
      where: {
        workspaceId: session.user.workspaceId,
        status: { not: 'DISCONNECTED' },
      },
      data: {
        status: 'DISCONNECTED',
        disconnectedAt: new Date(),
      },
    })

    // Create the new connected account
    const account = await prisma.whatsAppAccount.create({
      data: {
        workspaceId: session.user.workspaceId,
        businessName: meta.wabaName || validated.businessName,
        wabaId: validated.wabaId,
        phoneNumberId: validated.phoneNumberId,
        phoneNumber: meta.displayPhoneNumber || validated.phoneNumber,
        accessToken: encrypt(validated.accessToken),
        appId: process.env.META_APP_ID || 'direct',
        status: 'CONNECTED',
        qualityRating: meta.qualityRating,
        connectedAt: new Date(),
      },
    })

    // Notify workspace members
    const member = await prisma.workspaceMember.findFirst({
      where: { workspaceId: session.user.workspaceId },
      orderBy: { createdAt: 'asc' },
    })
    if (member) {
      await prisma.notification.create({
        data: {
          userId: member.userId,
          workspaceId: session.user.workspaceId,
          type: 'WHATSAPP_CONNECTED',
          title: 'WhatsApp connected',
          message: `WhatsApp Business account "${account.businessName}" (${account.phoneNumber}) has been connected.`,
        },
      })
    }

    return NextResponse.json({
      success: true,
      data: {
        id: account.id,
        businessName: account.businessName,
        phoneNumber: account.phoneNumber,
        phoneNumberId: account.phoneNumberId,
        wabaId: account.wabaId,
        status: account.status,
        qualityRating: account.qualityRating,
        verifiedName: meta.verifiedName,
        connectedAt: account.connectedAt?.toISOString() || null,
      },
    })
  } catch (error) {
    return handleApiError(error)
  }
}
