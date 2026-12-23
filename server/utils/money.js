//money is stored in lakhs. for messages people read: 45 -> "₹45 L", 420 -> "₹4.20 Cr" (same as client/src/utils/money.js)
const formatMoney=(lakhs)=>{
    if(lakhs<100) return `₹${lakhs} L`;
    const crores=lakhs/100;
    return `₹${Number.isInteger(crores) ? crores : crores.toFixed(2)} Cr`;
};

module.exports={formatMoney};
