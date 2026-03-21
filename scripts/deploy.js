const hre = require("hardhat");

async function main() {
  console.log("Deploying Aurora Mesh MVP contracts...");

  const AgentRegistry = await hre.ethers.getContractFactory("AgentRegistry");
  const agentRegistry = await AgentRegistry.deploy();
  await agentRegistry.deployed();
  console.log("AgentRegistry deployed to:", agentRegistry.address);

  const TaskMarket = await hre.ethers.getContractFactory("TaskMarket");
  const taskMarket = await TaskMarket.deploy(agentRegistry.address);
  await taskMarket.deployed();
  console.log("TaskMarket deployed to:", taskMarket.address);

  console.log("\n=== Deployment Complete ===");
  console.log("AgentRegistry:", agentRegistry.address);
  console.log("TaskMarket:", taskMarket.address);
  console.log("Polygon Amoy Testnet: https://amoy.polygon.technology");

  try {
    await hre.run("verify:verify", {
      address: agentRegistry.address,
      constructorArguments: [],
    });
    console.log("AgentRegistry verified");
  } catch (e) {
    console.log("AgentRegistry verification skipped:", e.message.slice(0, 100));
  }

  try {
    await hre.run("verify:verify", {
      address: taskMarket.address,
      constructorArguments: [agentRegistry.address],
    });
    console.log("TaskMarket verified");
  } catch (e) {
    console.log("TaskMarket verification skipped:", e.message.slice(0, 100));
  }
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
