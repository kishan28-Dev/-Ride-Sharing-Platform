/**
 * Razorpay payment flow (test mode):
 *   1. the page creates an order on our backend (POST /subscriptions/orders)
 *   2. open(orderResponse) opens Razorpay Checkout with that order id
 *   3. Razorpay calls `handler` with { razorpay_order_id, razorpay_payment_id, razorpay_signature }
 *   4. we send those to POST /subscriptions/verify -> the backend checks the signature
 *
 * MOCK mode (backend has no Razorpay keys, checkout.mode === 'mock'): a small
 * "test payment" dialog replaces Razorpay and signs the order with the known
 * mock secret, exactly like Razorpay would. Never used with real keys.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { FlaskConical } from 'lucide-react';
import { subscriptionApi } from '../api/subscriptionApi';
import { getErrorMessage } from '../api/client';
import { loadScript } from '../utils/loadScript';
import { Modal, Button, Alert } from '../components/ui';
import { formatCurrency } from '../utils/format';

const RAZORPAY_SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js';
const MOCK_SECRET = import.meta.env.VITE_MOCK_RAZORPAY_SECRET || 'mock_razorpay_secret';

/** HMAC-SHA256 in the browser (Web Crypto). Only for MOCK mode. */
async function hmacSha256Hex(secret, message) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function MockCheckoutModal({ order, onPay, onFail, onClose, paying }) {
  if (!order) return null;
  const { checkout } = order;
  return (
    <Modal
      open
      onClose={onClose}
      closeDisabled={paying}
      size="sm"
      title="Test payment"
      description={checkout.description}
      footer={
        <>
          <Button variant="secondary" onClick={onFail} disabled={paying}>
            Simulate failure
          </Button>
          <Button onClick={onPay} loading={paying}>
            Pay {formatCurrency(checkout.amount / 100)}
          </Button>
        </>
      }
    >
      <Alert tone="info" icon={FlaskConical} title="Razorpay MOCK mode">
        The backend has no Razorpay keys, so no real payment page opens. Add test keys (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) to use the real Razorpay test checkout.
      </Alert>
      <p className="mt-4 text-center text-3xl font-bold text-slate-900">{formatCurrency(checkout.amount / 100)}</p>
      <p className="text-center text-xs text-slate-500">Order {checkout.orderId}</p>
    </Modal>
  );
}

export function useCheckout({ onPaid } = {}) {
  const queryClient = useQueryClient();
  const [mockOrder, setMockOrder] = useState(null);
  const [opening, setOpening] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['subscription'] });
    queryClient.invalidateQueries({ queryKey: ['payments'] });
  };

  const verify = useMutation({
    mutationFn: subscriptionApi.verifyPayment,
    onSuccess: (result) => {
      setMockOrder(null);
      refresh();
      onPaid?.(result);
    },
    onError: (error) => toast.error(`Payment could not be verified: ${getErrorMessage(error)}`),
  });

  const markFailed = (orderId, reason) => subscriptionApi.markFailed(orderId, reason).catch(() => {}).finally(refresh);

  async function open(orderResponse) {
    const { checkout } = orderResponse;
    if (checkout.mode === 'mock') {
      setMockOrder(orderResponse);
      return;
    }
    try {
      setOpening(true);
      await loadScript(RAZORPAY_SCRIPT);
      const rzp = new window.Razorpay({
        key: checkout.key,
        amount: checkout.amount,
        currency: checkout.currency,
        order_id: checkout.orderId,
        name: checkout.name,
        description: checkout.description,
        prefill: checkout.prefill,
        theme: { color: '#0f766e' },
        handler: (response) => verify.mutate(response),
        modal: { ondismiss: () => markFailed(checkout.orderId, 'Checkout closed by the user') },
      });
      rzp.on('payment.failed', (response) => toast.error(response.error?.description || 'Payment failed'));
      rzp.open();
    } catch (error) {
      toast.error(getErrorMessage(error, error.message));
    } finally {
      setOpening(false);
    }
  }

  async function payMock() {
    const { orderId } = mockOrder.checkout;
    const paymentId = `pay_mock_${Date.now()}`;
    const signature = await hmacSha256Hex(MOCK_SECRET, `${orderId}|${paymentId}`);
    verify.mutate({ razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature });
  }

  function failMock() {
    markFailed(mockOrder.checkout.orderId, 'Test failure');
    setMockOrder(null);
    toast.error('Payment failed (test). Nothing was charged.');
  }

  const modal = (
    <MockCheckoutModal
      order={mockOrder}
      paying={verify.isPending}
      onPay={payMock}
      onFail={failMock}
      onClose={() => {
        markFailed(mockOrder.checkout.orderId, 'Checkout closed by the user');
        setMockOrder(null);
      }}
    />
  );

  return { open, modal, busy: opening || verify.isPending };
}
