
import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { Readable } from "stream";

import connectDB from "@/lib/db";
import User from "@/models/User";
import BusinessProfile from "@/models/BusinessProfile";
import { requireSalesman } from "@/lib/auth";
import cloudinary from "@/lib/cloudinary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

function jsonResponse(
  body: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      Pragma: "no-cache",
    },
  });
}

function isValidImageSignature(
  buffer: Buffer,
  mimeType: string
): boolean {
  if (mimeType === "image/jpeg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === "image/png") {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      )
    );
  }

  if (mimeType === "image/webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}

export async function POST(req: Request) {
  try {
    const auth = await requireSalesman();

    if (!auth) {
      return jsonResponse(
        { success: false, message: "Unauthorized. Salesman login required." },
        401
      );
    }

    await connectDB();

    const salesman = await User.findOne({
      _id: auth.id,
      role: "salesman",
    }).select(
      "_id isActive isArchived ownerId businessProfileId profile"
    );

    if (
      !salesman ||
      salesman.isActive === false ||
      salesman.isArchived === true
    ) {
      return jsonResponse(
        { success: false, message: "Salesman account is inactive or unavailable." },
        403
      );
    }

    if (
      !salesman.ownerId ||
      !salesman.businessProfileId ||
      !mongoose.isValidObjectId(salesman.ownerId) ||
      !mongoose.isValidObjectId(salesman.businessProfileId)
    ) {
      return jsonResponse(
        { success: false, message: "Invalid Business Profile assignment." },
        403
      );
    }

    const admin = await User.findOne({
      _id: salesman.ownerId,
      role: "admin",
      isActive: { $ne: false },
      isArchived: { $ne: true },
    }).select("_id");

    if (!admin) {
      return jsonResponse(
        { success: false, message: "Assigned Admin is inactive or unavailable." },
        403
      );
    }

    const businessProfile = await BusinessProfile.findOne({
      _id: salesman.businessProfileId,
      ownerId: admin._id,
      isActive: true,
    }).select("_id");

    if (!businessProfile) {
      return jsonResponse(
        { success: false, message: "Business Profile is invalid or inactive." },
        403
      );
    }

    const contentLength = Number(
      req.headers.get("content-length") || 0
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_FILE_SIZE + 100 * 1024
    ) {
      return jsonResponse(
        { success: false, message: "Image must not exceed 5 MB." },
        413
      );
    }

    const formData = await req.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return jsonResponse(
        { success: false, message: "No image file uploaded." },
        400
      );
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return jsonResponse(
        { success: false, message: "Only JPG, PNG and WEBP images are allowed." },
        400
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return jsonResponse(
        { success: false, message: "Image must be greater than 0 and less than 5 MB." },
        400
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (!isValidImageSignature(buffer, file.type)) {
      return jsonResponse(
        { success: false, message: "Invalid image file content." },
        400
      );
    }

    const uploadResult = await new Promise<{
      secure_url: string;
      public_id: string;
    }>((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: "salesmen",
          resource_type: "image",
          public_id: `salesman_${salesman._id.toString()}`,
          overwrite: true,
          invalidate: true,
          transformation: [
            { width: 600, height: 600, crop: "limit" },
            { quality: "auto", fetch_format: "auto" },
          ],
        },
        (error, result) => {
          if (error) {
            reject(error);
            return;
          }

          if (!result?.secure_url || !result.public_id) {
            reject(new Error("Cloudinary upload failed."));
            return;
          }

          resolve({
            secure_url: result.secure_url,
            public_id: result.public_id,
          });
        }
      );

      Readable.from(buffer).pipe(uploadStream);
    });

    salesman.set("profile.photo", uploadResult.secure_url);
    await salesman.save();

    return jsonResponse({
      success: true,
      message: "Profile photo uploaded successfully.",
      photo: uploadResult.secure_url,
      publicId: uploadResult.public_id,
    });
  } catch (error) {
    console.error(
      "SALESMAN PROFILE PHOTO ERROR:",
      error instanceof Error ? error.message : error
    );

    return jsonResponse(
      { success: false, message: "Unable to upload profile photo." },
      500
    );
  }
}
