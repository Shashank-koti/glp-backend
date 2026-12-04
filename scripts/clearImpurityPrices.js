import mongoose from 'mongoose';
import connectDB from '../src/config/database.js';
import SubProduct from '../src/models/SubProducts.js';

const isDryRun = process.argv.includes('--dry-run');
const uriArg = process.argv.find((arg) => arg.startsWith('--uri='));
if (uriArg) {
  process.env.MONGO_URI = uriArg.slice('--uri='.length).trim();
}

async function clearImpurityPrices() {
  try {
    await connectDB();

    const totalImpurities = await SubProduct.countDocuments({});
    const withPricedTiers = await SubProduct.countDocuments({
      'pricingTiers.price': { $ne: null, $exists: true },
    });
    const withTopLevelPrice = await SubProduct.collection.countDocuments({
      price: { $exists: true },
    });

    console.log('==================================================');
    console.log(`Clear Impurity Prices ${isDryRun ? '(DRY RUN)' : '(LIVE RUN)'}`);
    console.log('==================================================');
    console.log(`Total impurities (SubProducts)     : ${totalImpurities}`);
    console.log(`Impurities with non-empty prices   : ${withPricedTiers}`);
    console.log(`Legacy docs with top-level price   : ${withTopLevelPrice}`);

    if (isDryRun) {
      console.log('\nDry run complete. No database records were modified.');
      console.log('Run without --dry-run to clear all impurity prices.');
      return;
    }

    const defaultTiers = [
      { size: '25 mg', price: null, description: '', isBestValue: false },
      { size: '50 mg', price: null, description: '', isBestValue: false },
      { size: '100 mg', price: null, description: '', isBestValue: false },
    ];

    const tierUpdateResult = await SubProduct.collection.updateMany(
      {},
      { $set: { pricingTiers: defaultTiers } }
    );

    const legacyUnsetResult = await SubProduct.collection.updateMany(
      { price: { $exists: true } },
      { $unset: { price: '' } }
    );

    const remainingPriced = await SubProduct.countDocuments({
      'pricingTiers.price': { $ne: null, $exists: true },
    });

    console.log('\nUpdate Results:');
    console.log(`Matched impurities (with tiers)    : ${tierUpdateResult.matchedCount}`);
    console.log(`Modified impurities (tiers cleared): ${tierUpdateResult.modifiedCount}`);
    console.log(`Modified legacy top-level prices   : ${legacyUnsetResult.modifiedCount}`);
    console.log(`Remaining impurities with prices   : ${remainingPriced}`);
    console.log('==================================================');
  } catch (error) {
    console.error('Failed to clear impurity prices:', error?.message || error);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(process.exitCode || 0);
  }
}

clearImpurityPrices();
