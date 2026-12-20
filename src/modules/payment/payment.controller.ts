import Stripe from "stripe";
import { ObjectId } from "mongodb";
import {
  ordersCollection,
  paymentsCollection,
  productsCollection,
} from "../../config/db";
import env from "../../config/env";
import AppError from "../../errors/AppError";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { round2, serializeDoc, toObjectId } from "../../utils/serialize";

const stripe = env.STRIPE_SECRET_KEY
  ? new Stripe(env.STRIPE_SECRET_KEY)
  : null;

export const createCheckoutSession = catchAsync(async (req, res) => {
  if (!stripe) throw new AppError(500, "Stripe is not configured on the server");
  const rawIds: unknown = req.body?.productIds;
  const ids = Array.isArray(rawIds)
    ? [...new Set(rawIds.map((id) => String(id)))]
    : [];
  if (!ids.length) throw new AppError(400, "Your cart is empty");
  const objectIds = ids.map((id) => toObjectId(id));
  if (objectIds.some((id) => !id)) throw new AppError(400, "Invalid product in cart");
  const products = await productsCollection()
    .find({ _id: { $in: objectIds as ObjectId[] } })
    .toArray();
  if (products.length !== objectIds.length) {
    throw new AppError(400, "One or more products could not be found");
  }
  const notApproved = products.find((p) => p.status !== "Approved");
  if (notApproved) {
    throw new AppError(400, `${notApproved.name} is no longer available for purchase`);
  }

  const items = products.map((product) => {
    const price = Number(product.effectivePrice ?? product.regularPrice);
    const regularPrice = Number(product.regularPrice);
    const discountPrice =
      typeof product.discountPrice === "number" ? product.discountPrice : null;
    return {
      productId: product._id,
      name: product.name,
      thumbnail: product.thumbnail,
      sellerId: product.sellerId,
      sellerName: product.sellerName || "",
      regularPrice,
      discountPrice,
      price: round2(price),
      quantity: 1,
      commission: round2(price * 0.1),
      netEarning: round2(price * 0.9),
      downloadedAt: null,
      downloadCount: 0,
    };
  });
  const subtotal = round2(
    items.reduce((sum, item) => sum + item.regularPrice, 0)
  );
  const totalAmount = round2(
    items.reduce((sum, item) => sum + item.price, 0)
  );
  const discount = round2(Math.max(0, subtotal - totalAmount));

  const now = new Date();
  const orderNumber = `PX-${Date.now().toString(36).toUpperCase()}-${Math.floor(
    Math.random() * 900 + 100
  )}`;
  const orderDoc = {
    orderNumber,
    buyerId: req.user!._id,
    buyerName: req.user!.name,
    buyerEmail: req.user!.email,
    items,
    subtotal,
    discount,
    totalAmount,
    paymentStatus: "pending",
    orderStatus: "Pending Payment",
    paymentGateway: "Stripe",
    stripeSessionId: null as string | null,
    createdAt: now,
    updatedAt: now,
    paidAt: null as Date | null,
  };
  const result = await ordersCollection().insertOne(orderDoc);
  const orderId = result.insertedId;

  try {
    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: req.user!.email,
      line_items: items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: "usd",
          product_data: {
            name: item.name,
            description: `PixelMart digital product by ${item.sellerName || "creator"}`,
          },
          unit_amount: Math.round(item.price * 100),
        },
      })),
      metadata: {
        orderId: String(orderId),
        orderNumber,
        buyerId: req.user!.id,
      },
      success_url: `${env.CLIENT_URL}/payment/success?session_id={CHECKOUT_SESSION_ID}&orderId=${String(orderId)}`,
      cancel_url: `${env.CLIENT_URL}/payment/cancelled?orderId=${String(orderId)}`,
    });
    if (!session.url) throw new Error("Stripe did not return a checkout URL");
    await ordersCollection().updateOne(
      { _id: orderId },
      { $set: { stripeSessionId: session.id, updatedAt: new Date() } }
    );
    sendResponse(res, {
      statusCode: 201,
      success: true,
      message: "Checkout session created",
      data: {
        orderId: String(orderId),
        orderNumber,
        sessionId: session.id,
        checkoutUrl: session.url,
        subtotal,
        discount,
        totalAmount,
      },
    });
  } catch (error) {
    await ordersCollection().updateOne(
      { _id: orderId },
      {
        $set: {
          paymentStatus: "failed",
          orderStatus: "Payment Failed",
          updatedAt: new Date(),
        },
      }
    );
    const message =
      error instanceof Error ? error.message : "Unable to start payment";
    throw new AppError(502, `Payment gateway error: ${message}`);
  }
});

export const verifyPayment = catchAsync(async (req, res) => {
  if (!stripe) throw new AppError(500, "Stripe is not configured on the server");
  const sessionId = String(req.body?.sessionId || "").trim();
  if (!sessionId) throw new AppError(400, "sessionId is required");
  const order = await ordersCollection().findOne({ stripeSessionId: sessionId });
  if (!order) throw new AppError(404, "Order not found for this payment session");
  if (
    String(order.buyerId) !== String(req.user!._id) &&
    req.user!.role !== "Admin"
  ) {
    throw new AppError(403, "You cannot verify this payment");
  }
  if (order.paymentStatus === "paid") {
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message: "Payment already verified",
      data: { paid: true, order: serializeDoc(order) },
    });
  }
  const session = await stripe.checkout.sessions.retrieve(sessionId);
  if (session.payment_status !== "paid") {
    await ordersCollection().updateOne(
      { _id: order._id },
      { $set: { updatedAt: new Date() } }
    );
    return sendResponse(res, {
      statusCode: 200,
      success: true,
      message:
        session.payment_status === "unpaid"
          ? "Payment is not completed yet"
          : `Payment status: ${session.payment_status}`,
      data: { paid: false, paymentStatus: session.payment_status },
    });
  }
  const now = new Date();
  const transactionId =
    typeof session.payment_intent === "string"
      ? session.payment_intent
      : session.id;
  const updateResult = await ordersCollection().findOneAndUpdate(
    { _id: order._id, paymentStatus: { $ne: "paid" } },
    {
      $set: {
        paymentStatus: "paid",
        orderStatus: "Completed",
        paidAt: now,
        updatedAt: now,
        transactionId,
      },
    },
    { returnDocument: "after" }
  );
  const updatedOrder = updateResult || order;
  const alreadyPaid = !updateResult;
  if (!alreadyPaid) {
    for (const item of order.items as any[]) {
      await productsCollection().updateOne(
        { _id: item.productId },
        { $inc: { totalSales: item.quantity || 1 } }
      );
    }
    const existingPayment = await paymentsCollection().findOne({
      orderId: order._id,
    });
    if (!existingPayment) {
      await paymentsCollection().insertOne({
        orderId: order._id,
        orderNumber: order.orderNumber,
        transactionId,
        stripeSessionId: session.id,
        buyerId: order.buyerId,
        buyerName: order.buyerName,
        buyerEmail: order.buyerEmail,
        amount: round2((session.amount_total ?? 0) / 100),
        currency: session.currency || "usd",
        paymentGateway: "Stripe",
        status: "paid",
        paymentStatus: "paid",
        validationDate: now,
        gatewayDetails: {
          sessionId: session.id,
          paymentIntent: transactionId,
          paymentStatus: session.payment_status,
          amountTotal: session.amount_total,
          currency: session.currency,
          customerEmail: session.customer_details?.email || order.buyerEmail,
        },
        createdAt: now,
      });
    }
  }
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payment verified successfully",
    data: { paid: true, order: serializeDoc(updatedOrder) },
  });
});

export const adminListPayments = catchAsync(async (req, res) => {
  const filter: Record<string, any> = {};
  const status = String(req.query.status || "");
  if (status && status !== "all") filter.status = status;
  const search = String(req.query.search || req.query.transactionId || "").trim();
  if (search) {
    const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ transactionId: regex }, { orderNumber: regex }, { buyerEmail: regex }];
  }
  const page = Math.max(1, parseInt(String(req.query.page || "1"), 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(String(req.query.limit || "10"), 10) || 10));
  const total = await paymentsCollection().countDocuments(filter);
  const docs = await paymentsCollection()
    .find(filter)
    .sort({ validationDate: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Payments retrieved successfully",
    data: docs.map((p) => ({
      ...serializeDoc(p),
      orderId: String(p.orderId),
      buyerId: String(p.buyerId),
    })),
    meta: { total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) },
  });
});
