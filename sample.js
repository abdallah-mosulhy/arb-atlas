'use strict'

// Fictional checkout copy. Metadata shows up in neither the matrix nor the plan.
const snapshots = [
  ['en', {
    checkout: 'Checkout',
    delivery: 'Delivery address',
    eta: 'Arrives on {date}',
    '@eta': { placeholders: { date: { type: 'String' } } },
    order: 'Order #{id}',
    '@order': { placeholders: { id: { type: 'String' } } },
    instructions: 'Leave at the door',
    gift: 'Add a gift note',
    payment: 'Payment method',
    placeOrder: 'Place order'
  }],
  ['ar', {
    checkout: 'إتمام الشراء', delivery: 'عنوان التوصيل', order: 'طلب رقم {id}',
    instructions: 'اترك الطلب عند الباب', payment: 'طريقة الدفع', placeOrder: 'تأكيد الطلب'
  }],
  ['ar_EG', { checkout: 'كمّل الشراء', instructions: 'سيبه عند الباب', gift: 'ضيف رسالة للهدية' }],
  ['pt', {
    checkout: 'Finalizar compra', delivery: 'Morada de entrega', eta: 'Chega em {date}',
    order: 'Encomenda n.º {id}', instructions: 'Deixar à porta', payment: 'Método de pagamento',
    placeOrder: 'Comprar'
  }],
  ['pt_BR', { delivery: 'Endereço de entrega', order: 'Pedido nº {id}', payment: '' }],
  ['zh', {
    checkout: '结账', delivery: '收货地址', eta: '{date} 送达', order: '订单 #{id}',
    instructions: '放在门口', gift: '添加礼品留言', payment: '支付方式', placeOrder: '提交订单'
  }],
  ['zh_Hant', { checkout: '結帳', delivery: '送貨地址', order: '訂單 #{id}', payment: '付款方式' }],
  ['zh_Hant_TW', { delivery: '收件地址', eta: '預計 {date} 送達' }]
]

const sampleFiles = snapshots.map(([locale, entries]) => ({
  name: 'app_' + locale + '.arb',
  text: JSON.stringify({ '@@locale': locale, ...entries }, null, 2)
}))
if (typeof module !== 'undefined') module.exports = sampleFiles
