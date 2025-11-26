import axios from 'axios';

export const sendWhatsAppNotification = async (phoneNumber, message) => {
  try {
    // Format phone number (remove spaces and special characters)
    const formattedPhone = phoneNumber.replace(/[^\d+]/g, '');
    
    // Encode message for URL
    const encodedMessage = encodeURIComponent(message);
    
    // WhatsApp Business API URL (if you have API access)
    // For now, we'll use the web URL format
    const whatsappURL = `https://wa.me/${formattedPhone}?text=${encodedMessage}`;
    
    console.log(`📱 WhatsApp notification prepared for ${formattedPhone}`);
    console.log(`Message: ${message}`);
    console.log(`URL: ${whatsappURL}`);
    
    // If you have WhatsApp Business API credentials, implement actual API call here
    // Example:
    // const response = await axios.post(process.env.WHATSAPP_API_URL, {
    //   phone: formattedPhone,
    //   message: message
    // }, {
    //   headers: {
    //     'Authorization': `Bearer ${process.env.WHATSAPP_API_KEY}`
    //   }
    // });
    
    return {
      success: true,
      phone: formattedPhone,
      message: 'Notification prepared (WhatsApp Business API integration pending)'
    };
  } catch (error) {
    console.error('WhatsApp notification error:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};

export const sendBulkWhatsAppNotifications = async (recipients) => {
  try {
    const results = await Promise.all(
      recipients.map(({ phone, message }) => sendWhatsAppNotification(phone, message))
    );
    
    return {
      success: true,
      sent: results.filter(r => r.success).length,
      failed: results.filter(r => !r.success).length,
      results
    };
  } catch (error) {
    console.error('Bulk WhatsApp notification error:', error.message);
    return {
      success: false,
      error: error.message
    };
  }
};
